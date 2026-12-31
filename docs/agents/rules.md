# Rules

What to respect when you work on this server or its repository. They protect a machine that has no second copy.

## On the server

1. **No `sudo`.** Don't enter, guess or go around the password, and don't use Docker to become root. Write the command down for the person.
2. **Ask before you** delete data, stop a service that someone may be using, reboot, change the firewall, SSH or Tailscale, or publish anything.
3. **Never touch** the Windows and second Ubuntu partitions, or `backups/`.
4. **Secrets stay where they are.** Don't read, print, log or commit `server.env`, `config.toml`, keys or `~/.vnc`.
5. **Bind to `127.0.0.1`**, or to the Tailscale address when other devices need it. Docker: `-p 127.0.0.1:8080:80`.
6. **It is a small machine.** 19 GB of memory and 4 GB on the GPU, shared with everything else. Look at `/api/summary` before heavy work.
7. **Renders and voices** are tasks in Slop Studio, never a script.

## In the repository

1. Find out before you write. Live data is at `/api/summary`; a page that disagrees with it is out of date, so fix the page.
2. Keep one source for each fact: programs in `services.toml`, pages in `docs/`, colours in `tokens.css`.
3. Change the page in the same commit as the behaviour.
4. The dashboard stays standard library and `psutil`. It has no environment of its own.
5. Anything that changes something is a `POST`, and local only. Never a `GET`.
6. Run `python tools/run_tests.py` before you say it works. Say what you did not check.
7. Machine changes made with `sudo` go in [History](../reference/history.md), with how to undo them.

## Writing pages

Plain words, short sentences, present tense. The first paragraph says what the page is for, because it is also the summary in lists. Use the words in the [Glossary](../reference/glossary.md). Give a date to a fact that can change. Links between pages are relative (`../operate/security.md`), so they also work on GitHub.
