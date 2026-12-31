"""Running other programs, and small caches so that several viewers don't repeat the same work."""
import functools
import subprocess
import threading
import time


def run(*args, timeout=12):
    """The output of a command. Raises ValueError with its own message when it fails."""
    result = subprocess.run(args, capture_output=True, text=True, errors="replace", timeout=timeout)
    if result.returncode:
        raise ValueError(result.stderr.strip() or f"{args[0]} failed")
    return result.stdout


def output(*args, timeout=3):
    """The output of a command, or "" when it is missing, slow or fails."""
    try:
        return subprocess.run(args, capture_output=True, text=True, errors="replace", timeout=timeout).stdout
    except (OSError, subprocess.SubprocessError):
        return ""


def cached(seconds):
    """Keep a function's answer for some seconds. Callers that arrive meanwhile wait for the same one."""
    def wrap(fn):
        lock, kept = threading.Lock(), {}

        @functools.wraps(fn)
        def inner(*args):
            with lock:
                hit = kept.get(args)
                if hit and time.monotonic() - hit[0] < seconds:
                    return hit[1]
                value = fn(*args)
                kept[args] = time.monotonic(), value
                return value
        inner.clear = kept.clear
        return inner
    return wrap
