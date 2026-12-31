"""python3 -m dashboard            serve this machine
python3 -m dashboard --sample   serve made-up data, on localhost, to work on the site anywhere

DASH_PORT (8765) and DASH_HOSTS (more names to answer to, with commas) come from the environment.
"""
import argparse


def main():
    parser = argparse.ArgumentParser(prog="dashboard", description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--sample", action="store_true", help="made-up data instead of this machine")
    sampled = parser.parse_args().sample
    if sampled:
        from . import sample
        sample.install()
    from . import server
    server.serve(local_only=sampled)


if __name__ == "__main__":
    main()
