"""The wiki can't go stale without a test noticing: every page is listed, every link leads somewhere, and the API page names every endpoint."""
import re
import tomllib
import unittest

from dashboard import api, config, docs, registry


def slug(heading):
    """The anchor that GitHub and the wiki give a heading."""
    heading = re.sub(r"\[([^\]]+)\]\([^)]+\)", r"\1", heading.strip().lower())
    return re.sub(r"[^\w\- ]", "", heading).replace(" ", "-")


def anchors(path):
    text = re.sub(r"```.*?```", "", path.read_text(encoding="utf-8"), flags=re.S)
    return {slug(h) for h in re.findall(r"^#{1,6} (.+)$", text, re.M)}


class WikiTests(unittest.TestCase):
    def test_index_lists_every_page(self):
        listed = {f"{p['id']}.md" for c in docs.index()["categories"] for p in c["pages"]}
        files = {p.relative_to(config.DOCS).as_posix() for p in config.DOCS.rglob("*.md")}
        self.assertEqual(listed, files)

    def test_pages_have_a_title_and_a_summary(self):
        for c in docs.index()["categories"]:
            for p in c["pages"]:
                self.assertNotEqual(p["title"], "Untitled", p["id"])
                self.assertTrue(20 < len(p["summary"]) < 330, f"{p['id']}: {p['summary']!r}")

    def test_links_lead_somewhere(self):
        pages = [*config.DOCS.rglob("*.md"), config.REPO / "README.md", config.REPO / "AGENTS.md", *(config.REPO / "services").glob("*/README.md")]
        for page in pages:
            text = re.sub(r"```.*?```", "", page.read_text(encoding="utf-8"), flags=re.S)
            for link in re.findall(r"\]\(([^)\s]+)\)", text):
                if re.match(r"[a-z]+:", link) or link.startswith("/"):
                    continue
                path, _, anchor = link.partition("#")
                target = (page.parent / path).resolve() if path else page
                self.assertTrue(target.exists(), f"{page.name}: {link}")
                if anchor:
                    self.assertIn(anchor, anchors(target), f"{page.name}: {link}")

    def test_api_page_names_every_endpoint(self):
        text = (config.DOCS / "agents" / "api.md").read_text(encoding="utf-8")
        for e in api.ENDPOINTS + api.OTHERS:
            self.assertIn(f"`{e.path}", text, e.path)

    def test_services(self):
        pages = {p["id"] for c in docs.index()["categories"] for p in c["pages"]}
        text = (config.DOCS / "agents" / "services.md").read_text(encoding="utf-8")
        for s in registry.SERVICES:
            self.assertIn(s["docs"], pages, s["id"])
            self.assertIn(s["access"], ("tailnet", "local"))
            self.assertIn(f"`{s['unit']}`", text)
            if s["port"]:
                self.assertIn(str(s["port"]), text)
        ids = [s["id"] for s in registry.SERVICES]
        self.assertEqual(len(ids), len(set(ids)))

    def test_units_match_the_registry(self):
        known = {s["unit"] for s in registry.SERVICES}
        for unit in (config.REPO / "deploy" / "units").glob("*.service"):
            self.assertIn(unit.name, known)

    def test_index_file_is_plain(self):
        with open(config.DOCS / "index.toml", "rb") as f:
            for c in tomllib.load(f)["category"]:
                self.assertEqual(set(c), {"id", "title", "summary", "pages"})


if __name__ == "__main__":
    unittest.main()
