import { useEffect, useRef } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import access from "../content/wiki/access.html?raw";
import dashboard from "../content/wiki/dashboard.html?raw";
import hosting from "../content/wiki/hosting.html?raw";
import overview from "../content/wiki/overview.html?raw";
import reference from "../content/wiki/reference.html?raw";
import rendering from "../content/wiki/rendering.html?raw";
import setup from "../content/wiki/setup.html?raw";
import troubleshooting from "../content/wiki/troubleshooting.html?raw";
import "./Wiki.css";

const topics = [
  ["Overview", overview],
  ["Access and security", access],
  ["Windows and server setup", setup],
  ["Blender rendering", rendering],
  ["Dashboard and system metrics", dashboard],
  ["Website hosting and code", hosting],
  ["Troubleshooting and open tasks", troubleshooting],
  ["Software, code map and glossary", reference],
].map(([title, html]) => {
  const doc = new DOMParser().parseFromString(html, "text/html");
  const headings = Array.from(doc.querySelectorAll("h2[id], h3[id]"), (heading) => {
    heading.querySelectorAll(".tag").forEach((tag) => tag.remove());
    return { id: heading.id, text: heading.textContent.trim(), sub: heading.tagName === "H3" };
  });
  return { title, content: { __html: html }, headings };
});

const topicByAnchor = new Map(topics.flatMap((topic) => topic.headings.map(({ id }) => [id, topic])));

export default function Wiki() {
  const body = useRef(null);
  const { hash } = useLocation();
  const navigate = useNavigate();
  const anchor = hash.slice(1);
  const topic = topicByAnchor.get(anchor) ?? topics[0];
  const current = anchor || topics[0].headings[0].id;

  useEffect(() => {
    document.title = `${topic.title} · lenovo-server wiki`;
    addCopyButtons(body.current);
  }, [topic]);

  useEffect(() => {
    const target = document.getElementById(anchor);
    if (target && body.current.contains(target)) {
      target.scrollIntoView();
    } else {
      window.scrollTo(0, 0);
    }
  }, [anchor, topic]);

  function followWikiLink(event) {
    const link = event.target.closest("a[href^='#'], a[href^='/']");
    if (!link || link.target || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const href = link.getAttribute("href");
    if (href.startsWith("/api/") || href.startsWith("/files/")) return;
    event.preventDefault();
    navigate(href);
  }

  return (
    <div className="wiki">
      <aside className="wiki__side">
        <div className="wiki__brand">lenovo-server wiki</div>
        <nav aria-label="Wiki topics">
          <ul className="wiki__list">
            {topics.map((item) => {
              const [first, ...rest] = item.headings;
              return (
                <li key={first.id}>
                  <Link
                    to={`#${first.id}`}
                    className={`wiki__toc${item === topic ? " is-current" : ""}`}
                    aria-current={current === first.id ? "location" : undefined}
                  >
                    {item.title}
                  </Link>
                  {item === topic && rest.length > 0 && (
                    <ul className="wiki__list wiki__sections">
                      {rest.map((heading) => (
                        <li key={heading.id}>
                          <Link
                            to={`#${heading.id}`}
                            className={`wiki__toc${heading.sub ? " wiki__toc--sub" : ""}`}
                            aria-current={current === heading.id ? "location" : undefined}
                          >
                            {heading.text}
                          </Link>
                        </li>
                      ))}
                    </ul>
                  )}
                </li>
              );
            })}
          </ul>
        </nav>
        <Link className="btn btn--primary wiki__cta" to="/dashboard">
          Open the dashboard →
        </Link>
      </aside>
      <main className="wiki__main">
        <h1>{topic.title}</h1>
        <article
          key={topic.title}
          ref={body}
          className="prose"
          onClick={followWikiLink}
          dangerouslySetInnerHTML={topic.content}
        />
      </main>
    </div>
  );
}

/** Adds a "Copy" button to each code block. It copies the code without the grey # comments. */
function addCopyButtons(root) {
  root.querySelectorAll("pre").forEach((pre) => {
    if (pre.querySelector(".copy")) return;
    const b = document.createElement("button");
    b.className = "copy";
    b.textContent = "Copy";
    b.addEventListener("click", () => {
      const clone = pre.querySelector("code").cloneNode(true);
      clone.querySelectorAll(".c").forEach((c) => c.remove());
      const text = clone.textContent.split("\n").map((l) => l.replace(/\s+$/, "")).join("\n").trim();
      const done = () => {
        b.textContent = "Copied";
        setTimeout(() => (b.textContent = "Copy"), 1200);
      };
      // The clipboard API needs https or localhost; plain http over the tailnet uses the fallback.
      const fallback = () => {
        const ta = document.createElement("textarea");
        ta.value = text;
        document.body.appendChild(ta);
        ta.select();
        try {
          document.execCommand("copy");
          done();
        } finally {
          ta.remove();
        }
      };
      if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(text).then(done, fallback);
      else fallback();
    });
    pre.appendChild(b);
  });
}
