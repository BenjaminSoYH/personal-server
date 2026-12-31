"""The wiki. docs/index.toml gives the categories and the order of pages; each page is a Markdown file.

Files are read when asked for, so an edit shows after a refresh, without a build or a restart. The title is
the page's first heading and the summary its first paragraph, so nothing is written twice.
"""
import re
import tomllib

from . import config


def _describe(text):
    title = re.search(r"^# (.+)$", text, re.M)
    after = text[title.end():] if title else text
    first = next((p for p in re.split(r"\n\s*\n", after.strip()) if p and not p.startswith(("#", "|", "```", ">", "-"))), "")
    summary = re.sub(r"\[([^\]]+)\]\([^)]+\)", r"\1", " ".join(first.split()))
    return title.group(1).strip() if title else "Untitled", re.sub(r"[*`]", "", summary)


def index():
    with open(config.DOCS / "index.toml", "rb") as f:
        categories = tomllib.load(f)["category"]
    out = []
    for c in categories:
        pages = []
        for name in c["pages"]:
            text = (config.DOCS / c["id"] / f"{name}.md").read_text(encoding="utf-8")
            title, summary = _describe(text)
            pages.append({"id": f"{c['id']}/{name}", "title": title, "summary": summary,
                          "raw": f"/api/docs/{c['id']}/{name}"})
        out.append({"id": c["id"], "title": c["title"], "summary": c["summary"], "pages": pages})
    return {"categories": out}


def page(page_id):
    """The Markdown of one page, or None. Only pages in the index are served."""
    category, _, name = page_id.partition("/")
    with open(config.DOCS / "index.toml", "rb") as f:
        listed = any(c["id"] == category and name in c["pages"] for c in tomllib.load(f)["category"])
    return (config.DOCS / category / f"{name}.md").read_text(encoding="utf-8") if listed else None


def search(words):
    """Pages that contain every word, best first: [{id, title, category, line}]."""
    words = [w for w in words.lower().split() if w]
    found = []
    if not words:
        return found
    for c in index()["categories"]:
        for p in c["pages"]:
            text = page(p["id"])
            low = text.lower()
            if not all(w in low for w in words):
                continue
            title_hits = sum(w in p["title"].lower() for w in words)
            lines = [ln.strip() for ln in text.splitlines()[1:] if ln.strip() and not re.match(r"^\|[\s|:-]+\|$", ln.strip())]
            line = max(lines, key=lambda ln: sum(w in ln.lower() for w in words), default="")
            clean = re.sub(r"\[([^\]]+)\]\([^)]+\)", r"\1", line).strip("|#>- ").replace("`", "").replace("*", "")
            found.append((-title_hits, -sum(low.count(w) for w in words),
                          {"id": p["id"], "title": p["title"], "category": c["title"], "line": clean[:180]}))
    found.sort(key=lambda x: x[:2])
    return [x[2] for x in found]


def llms_txt():
    """/llms.txt: where an AI agent starts, with a link to every page as Markdown."""
    categories = sorted(index()["categories"], key=lambda c: c["id"] != "agents")
    out = ["# lenovo-server", "",
           "> A personal home server on a private Tailscale network. This site has its live data as JSON and its documentation as Markdown.", "",
           "Everything below answers plain GET requests, without a login. `/api` lists the endpoints. "
           "`/llms-full.txt` is the whole \"For AI agents\" category in one file.", ""]
    for c in categories:
        out += [f"## {c['title']}", "", *(f"- [{p['title']}]({p['raw']}): {p['summary']}" for p in c["pages"]), ""]
    return "\n".join(out)


def llms_full():
    agents = next(c for c in index()["categories"] if c["id"] == "agents")
    return "\n\n---\n\n".join(page(p["id"]).strip() for p in agents["pages"]) + "\n"
