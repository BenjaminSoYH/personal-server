"""services/services.toml: the programs the dashboard knows by name."""
import tomllib

from . import config

DEFAULTS = {"port": None, "health": None, "repo": None, "optional": False}


def load():
    with open(config.REGISTRY, "rb") as f:
        return [{**DEFAULTS, **s} for s in tomllib.load(f)["service"]]


SERVICES = load()
PORT_NAMES = {22: "SSH", 80: "HTTP", 443: "HTTPS", 445: "File sharing", 3389: "Remote Desktop", 8801: "Slop Studio renderer",
              **{s["port"]: s["name"] for s in SERVICES if s["port"]}}
