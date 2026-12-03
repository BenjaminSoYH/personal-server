import { useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import wikiHtml from "../content/wiki.html?raw";
import "./Wiki.css";

// The wiki's text lives in src/content/wiki.html (our own file, not user input).
// The sidebar is built from its <h2 id> and <h3 id> headings, so adding a section there
// adds it to the sidebar too.

export default function Wiki() {
  const body = useRef(null);
  const [toc, setToc] = useState([]);
  const [current, setCurrent] = useState(null);
  const location = useLocation();
  const navigate = useNavigate();

  useEffect(() => {
    document.title = "lenovo-server wiki";
    const root = body.current;
    setToc([...root.querySelectorAll("h2[id], h3[id]")].map((h) => ({ id: h.id, text: h.textContent, sub: h.tagName === "H3" })));
    addCopyButtons(root);

    // Highlight the section being read.
    const heads = [...root.querySelectorAll("h2[id]")];
    const io = new IntersectionObserver(
      (entries) => {
        const visible = entries.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (visible[0]) setCurrent(visible[0].target.id);
      },
      { rootMargin: "-60px 0px -70% 0px" },
    );
    heads.forEach((h) => io.observe(h));

    // Links to other pages of this site open without a full reload.
    const onClick = (e) => {
      const a = e.target.closest("a[href^='/']");
      if (!a || a.target || e.metaKey || e.ctrlKey || e.shiftKey || /^\/(api|files)\//.test(a.getAttribute("href"))) return;
      e.preventDefault();
      navigate(a.getAttribute("href"));
    };
    root.addEventListener("click", onClick);
    return () => {
      io.disconnect();
      root.removeEventListener("click", onClick);
    };
  }, [navigate]);

  // Arriving at /docs#section (from another page or a bookmark): jump to it.
  useEffect(() => {
    if (!location.hash) return;
    const el = document.getElementById(decodeURIComponent(location.hash.slice(1)));
    if (el) el.scrollIntoView();
  }, [location.hash, toc]);

  return (
    <div className="wiki">
      <aside className="wiki__side">
        <div className="wiki__brand">lenovo-server wiki</div>
        <div className="wiki__brand-sub">Personal home server · updated 3 Dec 2026</div>
        <nav>
          {toc.map((t) => (
            <a key={t.id} href={`#${t.id}`} className={`wiki__toc${t.sub ? " wiki__toc--sub" : ""}${current === t.id ? " is-current" : ""}`}>
              {t.text}
            </a>
          ))}
        </nav>
        <Link className="btn btn--primary wiki__cta" to="/dashboard">
          Open the dashboard →
        </Link>
      </aside>
      <main className="wiki__main">
        <article ref={body} className="prose" dangerouslySetInnerHTML={{ __html: wikiHtml }} />
        <footer className="prose-footer">
          Source: <code>applications/system-dashboard/web/src/content/wiki.html</code>. After editing, rebuild with <code>npm run build</code> in{" "}
          <code>web/</code> and refresh.
        </footer>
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
