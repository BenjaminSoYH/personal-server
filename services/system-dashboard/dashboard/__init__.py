"""lenovo-server's dashboard: a JSON API about this machine, the wiki, and the site that shows both.

config      ports, folders and which Host names are answered
shell       running other programs, and small caches
registry    services/services.toml
docs        docs/index.toml and the Markdown pages
sampler     the one thread that measures CPU, network and disk rates and keeps 24 hours of history
hardware    specs, live stats, GPU and temperatures
processes   processes, and how CPU, RAM and GPU memory split between programs
inventory   systemd units, containers, known apps, and starting or stopping them
network     interfaces, Tailscale and who is connected
summary     one small answer: is the machine well, and if not, what is wrong
api         the table of endpoints
server      HTTP
sample      made-up data, to work on the site away from the server
"""
