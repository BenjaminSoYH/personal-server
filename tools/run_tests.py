"""Run every Python test, one process for each service, at the same time.

    python tools/run_tests.py               everything
    python tools/run_tests.py dashboard     only services with this word in their name
"""
import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

SERVICES = Path(__file__).resolve().parents[1] / "services"


def run(service):
    done = subprocess.run([sys.executable, "-m", "unittest", "discover", "-s", "tests", "-t", "."], cwd=service,
                          capture_output=True, text=True, timeout=300)
    return service.name, done.returncode, done.stderr.strip()


def main():
    found = [p.parent for p in sorted(SERVICES.glob("*/tests")) if not sys.argv[1:] or any(w in p.parent.name for w in sys.argv[1:])]
    if not found:
        sys.exit("No tests match")
    with ThreadPoolExecutor() as pool:
        results = list(pool.map(run, found))
    for name, code, text in results:
        print(f"{'ok  ' if code == 0 else 'FAIL'} {name}: {text if code else text.splitlines()[-3]}")
    sys.exit(any(code for _, code, _ in results))


if __name__ == "__main__":
    main()
