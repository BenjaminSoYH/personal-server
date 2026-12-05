"""Video jobs for slop-maker: a queue on this server, worked through by a worker on another PC (crystal).

Planning happens anywhere; a video is queued when its story.py is pushed to GitHub. This server keeps
its own clone of the repo, pulls it every couple of minutes, and queues a job for every story folder
that is new or whose story.py changed. The first pull only records what's already there, so the
videos made before this existed aren't queued again.

The worker (applications/jobs-worker/worker.py) asks for work every few seconds. It's handed a job
only when one of these holds:

    run_all   someone pressed "Run all queued"; stays on until the queue is empty or "Stop" is pressed
    auto      the "my PC is free" box is ticked AND a browser has the Jobs page open (it checks in
              every 15 s; PAGE_FRESH seconds without a check-in counts as closed)

A job is "video" (Blender render, then voices and captions: make.py <folder>) or "audio" (only the
voices and captions: make.py <folder> --audio, which needs the folder's video.mp4).

Data lives in /srv/personal-server/jobs/: state.json and results/<job id>/ (final.mp4, video.mp4,
make.log, check.txt, preview.png, worker.log).
"""
import hashlib
import json
import os
import re
import subprocess
import threading
import time
from pathlib import Path

REPO_URL = os.environ.get("SLOP_REPO", "git@github.com:Goodmorningqwq/slop-maker.git")
BRANCH = os.environ.get("SLOP_BRANCH", "main")
REPO = Path("/srv/personal-server/workspaces/slop-maker")
STORIES = "ad-maker/outputs/blender"
DATA = Path("/srv/personal-server/jobs")
RESULTS = DATA / "results"
STATE = DATA / "state.json"

SYNC_EVERY = 120  # seconds between GitHub pulls
PAGE_FRESH = 150  # the Jobs page counts as open this long after its last check-in (hidden tabs check in ~1/min)
WORKER_FRESH = 30  # the worker counts as online this long after its last request
LOST_AFTER = 600  # a running job with no progress report for this long is marked failed
UPLOAD_NAMES = {"final.mp4", "video.mp4", "make.log", "check.txt", "preview.png", "worker.log"}
MAX_UPLOAD = 8 * 1024**3
KINDS = {"video", "audio"}
FOLDER_RE = re.compile(r"^[A-Za-z0-9][A-Za-z0-9_.-]{0,120}$")
ID_RE = re.compile(r"^[A-Za-z0-9][A-Za-z0-9_.-]{0,160}$")
GIT_ENV = {**os.environ, "GIT_SSH_COMMAND": "ssh -o BatchMode=yes -o ConnectTimeout=15", "GIT_TERMINAL_PROMPT": "0"}

_lock = threading.RLock()
_sync_lock = threading.Lock()
_state = None
_repo = {"commit": None, "synced": None, "error": None, "syncing": False}
_stories = []  # [{folder, title, frames, tts, hash, hold}]


# ---------- state ----------

def _load():
    global _state
    if _state is None:
        try:
            _state = json.loads(STATE.read_text())
        except (OSError, ValueError):
            _state = {}
        _state.setdefault("baseline", False)
        _state.setdefault("seen", {})
        _state.setdefault("jobs", [])
        _state.setdefault("settings", {"auto": False, "run_all": False})
        _state.setdefault("page_seen", 0)
        _state.setdefault("worker", {})
    return _state


def _save():
    DATA.mkdir(parents=True, exist_ok=True)
    tmp = STATE.with_suffix(".tmp")
    tmp.write_text(json.dumps(_state, indent=1))
    os.replace(tmp, STATE)


def _job(job_id):
    for j in _load()["jobs"]:
        if j["id"] == job_id:
            return j
    return None


def _new_job(folder, kind, reason):
    s = _load()
    story = next((x for x in _stories if x["folder"] == folder), None)
    stamp = time.strftime("%Y%m%d-%H%M%S")
    job_id = f"{folder}-{stamp}"
    n = 2
    while _job(job_id):
        job_id = f"{folder}-{stamp}-{n}"
        n += 1
    job = {
        "id": job_id, "folder": folder, "kind": kind, "reason": reason, "status": "queued",
        "title": story["title"] if story else folder, "frames_total": story["frames"] if story else None,
        "tts": story["tts"] if story else None, "story_hash": story["hash"] if story else None,
        "created": time.time(), "started": None, "ended": None, "reported": None, "commit": None,
        "stage": None, "frames_done": 0, "log_tail": [], "error": None, "files": [], "worker": None, "cancel": False,
    }
    s["jobs"].append(job)
    return job


# ---------- the repo ----------

def _git(*args, timeout=120):
    return subprocess.run(["git", "-C", str(REPO), *args], capture_output=True, text=True, timeout=timeout, env=GIT_ENV)


def _story_info(path):
    text = path.read_text(encoding="utf-8", errors="replace")
    doc = re.match(r'\s*(?:"""|\'\'\')(.*?)(?:"""|\'\'\')', text, re.S)
    title = doc.group(1).strip().splitlines()[0].strip() if doc and doc.group(1).strip() else path.parent.name
    frames = None
    m = re.search(r"^FPS\s*,\s*FRAMES\s*=\s*\d+\s*,\s*(\d+)\s*$", text, re.M) or re.search(r"^FRAMES\s*=\s*(\d+)\s*$", text, re.M)
    if m:
        frames = int(m.group(1))
    tts = re.search(r"^TTS\s*=\s*[\"'](\w+)[\"']", text, re.M)
    return {
        "folder": path.parent.name, "title": title, "frames": frames, "tts": tts.group(1) if tts else None,
        "hash": hashlib.sha1(text.encode("utf-8")).hexdigest()[:12], "hold": (path.parent / "hold.txt").exists(),
    }


def sync():
    """Pull the repo and queue new or changed stories. Safe to call from any thread."""
    global _stories
    if not _sync_lock.acquire(blocking=False):
        return
    try:
        _repo["syncing"] = True
        if not (REPO / ".git").is_dir():
            REPO.parent.mkdir(parents=True, exist_ok=True)
            r = subprocess.run(["git", "clone", "--branch", BRANCH, REPO_URL, str(REPO)], capture_output=True, text=True,
                               timeout=600, env=GIT_ENV)
        else:
            r = _git("fetch", "--quiet", "origin", BRANCH)
            if r.returncode == 0:
                r = _git("reset", "--quiet", "--hard", f"origin/{BRANCH}")
        if r.returncode != 0:
            _repo["error"] = (r.stderr or r.stdout).strip()[-400:] or "git failed"
            return
        _repo["error"] = None
        _repo["commit"] = _git("rev-parse", "HEAD").stdout.strip()
        _repo["synced"] = time.time()
        stories = []
        for p in sorted((REPO / STORIES).glob("*/story.py")):
            try:
                stories.append(_story_info(p))
            except OSError:
                pass
        with _lock:
            _stories = stories
            s = _load()
            if not s["baseline"]:
                # First pull: everything that exists now was made before the queue existed.
                s["seen"] = {x["folder"]: x["hash"] for x in stories}
                s["baseline"] = True
            else:
                for x in stories:
                    if s["seen"].get(x["folder"]) == x["hash"]:
                        continue
                    new = x["folder"] not in s["seen"]
                    s["seen"][x["folder"]] = x["hash"]
                    if x["hold"]:
                        continue
                    waiting = [j for j in s["jobs"] if j["folder"] == x["folder"] and j["status"] in ("queued", "held")]
                    if waiting:  # already queued: it will be made from the newest commit anyway
                        waiting[0]["story_hash"], waiting[0]["frames_total"] = x["hash"], x["frames"]
                        continue
                    _new_job(x["folder"], "video", "new story" if new else "story changed")
            _save()
    except (subprocess.SubprocessError, OSError) as e:
        _repo["error"] = str(e)
    finally:
        _repo["syncing"] = False
        _sync_lock.release()


def start_background_sync():
    def loop():
        while True:
            sync()
            time.sleep(SYNC_EVERY)
    threading.Thread(target=loop, daemon=True, name="jobs-sync").start()


def repo_archive(commit):
    """A Popen streaming `git archive` of commit as tar, or None if commit isn't a full hash we know."""
    if not re.fullmatch(r"[0-9a-f]{40}", commit or ""):
        return None
    if _git("cat-file", "-e", f"{commit}^{{commit}}").returncode != 0:
        return None
    return subprocess.Popen(["git", "-C", str(REPO), "archive", "--format=tar", commit], stdout=subprocess.PIPE,
                            stderr=subprocess.DEVNULL)


# ---------- reads ----------

def _can_run(s, now):
    st = s["settings"]
    return st["run_all"] or (st["auto"] and now - s["page_seen"] < PAGE_FRESH)


def _expire(s, now):
    for j in s["jobs"]:
        if j["status"] == "running" and now - (j["reported"] or j["started"] or now) > LOST_AFTER:
            j.update(status="failed", ended=now, error="The worker stopped reporting (crystal turned off, asleep or disconnected).")


def overview():
    now = time.time()
    with _lock:
        s = _load()
        _expire(s, now)
        w = s["worker"]
        jobs = sorted(s["jobs"], key=lambda j: j["created"], reverse=True)
        queued = [j for j in s["jobs"] if j["status"] == "queued"]
        return {
            "jobs": jobs[:200],
            "settings": s["settings"],
            "page_open": now - s["page_seen"] < PAGE_FRESH,
            "will_run": bool(queued) and _can_run(s, now),
            "worker": {**w, "online": bool(w.get("seen")) and now - w["seen"] < WORKER_FRESH},
            "repo": {**_repo, "url": REPO_URL, "branch": BRANCH},
            "stories": _stories,
            "time": now,
        }


# ---------- page actions ----------

def heartbeat():
    with _lock:
        _load()["page_seen"] = time.time()
    return {"ok": True}


def control(body):
    """{"action": "run_all" | "stop" | "sync" | "queue" | "hold" | "unhold" | "remove" | "cancel" | "retry" | "kind",
    "auto": bool, "id": job id, "folder": story folder, "kind": "video" | "audio"}"""
    action = body.get("action")
    if action == "sync":
        threading.Thread(target=sync, daemon=True).start()
        return {"ok": True}
    with _lock:
        s = _load()
        if "auto" in body:
            s["settings"]["auto"] = bool(body["auto"])
            s["page_seen"] = time.time()
        if action == "run_all":
            s["settings"]["run_all"] = True
        elif action == "stop":
            s["settings"]["run_all"] = False
            s["settings"]["auto"] = False
        elif action == "queue":
            folder, kind = body.get("folder", ""), body.get("kind", "video")
            if not FOLDER_RE.match(folder) or kind not in KINDS or not any(x["folder"] == folder for x in _stories):
                raise ValueError("unknown story or kind")
            if any(j["folder"] == folder and j["status"] in ("queued", "held", "running") for j in s["jobs"]):
                raise ValueError("that story is already in the queue")
            _new_job(folder, kind, "queued by hand")
        elif action in ("hold", "unhold", "remove", "cancel", "retry", "kind"):
            j = _job(body.get("id", ""))
            if not j:
                raise ValueError("no such job")
            if action == "hold" and j["status"] == "queued":
                j["status"] = "held"
            elif action == "unhold" and j["status"] == "held":
                j["status"] = "queued"
            elif action == "remove" and j["status"] in ("queued", "held", "done", "failed", "cancelled"):
                s["jobs"].remove(j)
            elif action == "cancel" and j["status"] == "running":
                j["cancel"] = True
            elif action == "kind" and j["status"] in ("queued", "held") and body.get("kind") in KINDS:
                j["kind"] = body["kind"]
            elif action == "retry" and j["status"] in ("failed", "cancelled", "done"):
                if any(x["folder"] == j["folder"] and x["status"] in ("queued", "held", "running") for x in s["jobs"]):
                    raise ValueError("that story is already in the queue")
                _new_job(j["folder"], body.get("kind") if body.get("kind") in KINDS else j["kind"], "retry")
            else:
                raise ValueError(f"can't {action} a {j['status']} job")
        elif action is not None:
            raise ValueError("unknown action")
        _save()
    return {"ok": True}


# ---------- worker calls ----------

def _touch_worker(body):
    w = _load()["worker"]
    w["seen"] = time.time()
    for k in ("name", "version", "gpu", "python", "blender", "tts"):
        if body.get(k) is not None:
            w[k] = str(body[k])[:200]


def _video_source(folder):
    """The newest finished job of this folder that has a video.mp4, for voice-only jobs."""
    done = [j for j in _load()["jobs"] if j["folder"] == folder and "video.mp4" in j["files"]]
    return max(done, key=lambda j: j["ended"] or 0)["id"] if done else None


def claim(body):
    """Worker asks for work. Returns {"job": {...}} or {"job": None, "why": "..."}."""
    now = time.time()
    with _lock:
        s = _load()
        _touch_worker(body)
        name = s["worker"].get("name")
        for j in s["jobs"]:  # a job this worker was running when it restarted is gone
            if j["status"] == "running" and j["worker"] == name:
                j.update(status="failed", ended=now, error="The worker restarted while this job was running.")
        queued = [j for j in s["jobs"] if j["status"] == "queued"]
        if not queued:
            if s["settings"]["run_all"]:
                s["settings"]["run_all"] = False
                _save()
            return {"job": None, "why": "queue empty"}
        if not _can_run(s, now):
            _save()
            return {"job": None, "why": "waiting for Run all, or the box ticked with the page open"}
        if not _repo["commit"]:
            return {"job": None, "why": "server hasn't pulled the repo yet"}
        j = min(queued, key=lambda x: x["created"])
        j.update(status="running", started=now, reported=now, worker=name, commit=_repo["commit"], stage="starting",
                 frames_done=0, log_tail=[], error=None, files=[], cancel=False)
        story = next((x for x in _stories if x["folder"] == j["folder"]), None)
        if story:
            j["frames_total"], j["story_hash"], j["title"], j["tts"] = story["frames"], story["hash"], story["title"], story["tts"]
        _save()
        out = {k: j[k] for k in ("id", "folder", "kind", "commit", "frames_total", "title")}
        out["video_from"] = _video_source(j["folder"]) if j["kind"] == "audio" else None
        return {"job": out}


def progress(body):
    with _lock:
        s = _load()
        _touch_worker(body)
        j = _job(body.get("id", ""))
        if not j or j["status"] != "running":
            return {"cancel": True}
        j["reported"] = time.time()
        if body.get("stage"):
            j["stage"] = str(body["stage"])[:80]
        if isinstance(body.get("frames_done"), int):
            j["frames_done"] = body["frames_done"]
        if isinstance(body.get("log_tail"), list):
            j["log_tail"] = [str(x)[:300] for x in body["log_tail"][-20:]]
        return {"cancel": j["cancel"]}


def finish(body):
    with _lock:
        s = _load()
        _touch_worker(body)
        j = _job(body.get("id", ""))
        if not j:
            return {"ok": False}
        status = body.get("status")
        j["status"] = status if status in ("done", "failed", "cancelled") else "failed"
        j["ended"] = time.time()
        j["error"] = str(body["error"])[:4000] if body.get("error") else None
        if isinstance(body.get("log_tail"), list):
            j["log_tail"] = [str(x)[:300] for x in body["log_tail"][-20:]]
        j["stage"] = None
        d = RESULTS / j["id"]
        j["files"] = sorted(f.name for f in d.iterdir() if f.is_file()) if d.is_dir() else []
        _save()
        return {"ok": True}


def upload_path(job_id, name):
    """Where an upload for this job goes, or None if the job or file name isn't allowed."""
    with _lock:
        j = _job(job_id or "")
        if not j or j["status"] != "running" or name not in UPLOAD_NAMES:
            return None
        d = RESULTS / j["id"]
        d.mkdir(parents=True, exist_ok=True)
        return d / name


def uploaded(job_id, name):
    with _lock:
        j = _job(job_id)
        if j and name not in j["files"]:
            j["files"] = sorted(set(j["files"]) | {name})


def result_file(job_id, name):
    if not ID_RE.match(job_id or "") or name not in UPLOAD_NAMES:
        return None
    p = RESULTS / job_id / name
    return p if p.is_file() else None
