import { useEffect, useMemo, useState } from "react";
import Markdown from "react-markdown";
import { Link, useLocation, useParams } from "react-router-dom";
import remarkGfm from "remark-gfm";
import { usePoll } from "../hooks/usePoll.js";
import { getJSON, getText } from "../lib/api.js";
import Copy from "../ui/Copy.jsx";
import Icon from "../ui/Icon.jsx";
import Page from "../ui/Page.jsx";
import "./Wiki.css";

const REPOSITORY = "https://github.com/BenjaminSoYH/personal-server/blob/main";

/** The anchor GitHub gives a heading. tests/test_docs.py uses the same rule. */
const slug = (text) => text.trim().toLowerCase().replace(/[^\p{L}\p{N}_\- ]/gu, "").replaceAll(" ", "-");
const plain = (node) => (typeof node === "string" ? node : Array.isArray(node) ? node.map(plain).join("") : node?.props ? plain(node.props.children) : "");

/** Where a link in docs/<page>.md leads on this site. Pages are files in docs/, everything else is on GitHub. */
function resolve(href, page) {
  if (/^[a-z]+:/i.test(href) || href.startsWith("/") || href.startsWith("#")) return href;
  const url = new URL(href, `http://x/docs/${page}.md`);
  const found = url.pathname.match(/^\/docs\/(.+)\.md$/);
  return found ? `/docs/${found[1]}${url.hash}` : REPOSITORY + url.pathname;
}

function components(page) {
  const heading = (Tag) => ({ children }) => {
    const id = slug(plain(children));
    return <Tag id={id}>{children}<a className="anchor" href={`#${id}`} aria-label="Link to this part">#</a></Tag>;
  };
  return {
    h1: () => null, // the page's title is drawn above
    h2: heading("h2"),
    h3: heading("h3"),
    a({ href = "", children }) {
      const to = resolve(href, page);
      if (to.startsWith("#")) return <a href={to}>{children}</a>;
      return to.startsWith("/") && !/^\/(api|llms)/.test(to) ? <Link to={to}>{children}</Link> : <a href={to}>{children}</a>;
    },
    table: ({ children }) => <div className="table-wrap"><table>{children}</table></div>,
    // A table without words in its header is a list of facts: leave the empty row out.
    thead: ({ children }) => (plain(children).trim() ? <thead>{children}</thead> : null),
    pre: ({ children }) => <div className="code"><pre tabIndex={0}>{children}</pre><Copy className="code__copy" text={plain(children).trimEnd()} /></div>,
  };
}

function headings(text) {
  return [...text.replace(/```[\s\S]*?```/g, "").matchAll(/^(##|###) (.+)$/gm)].map(([, level, name]) => {
    const words = name.replace(/\[([^\]]+)\]\([^)]+\)/g, "$1").replace(/[*`]/g, "");
    return { id: slug(words), name: words, sub: level === "###" };
  });
}

function Search({ onOpen }) {
  const [query, setQuery] = useState("");
  const [found, setFound] = useState(null);
  useEffect(() => {
    if (!query.trim()) { setFound(null); return undefined; }
    let current = true;
    const timer = setTimeout(() => getJSON(`/api/docs/search?q=${encodeURIComponent(query)}`).then((r) => current && setFound(r), () => current && setFound([])), 150);
    return () => { current = false; clearTimeout(timer); };
  }, [query]);
  const close = () => { setQuery(""); onOpen?.(); };
  return (
    <div className="wiki-search" onKeyDown={(e) => e.key === "Escape" && setQuery("")}>
      <Icon name="search" size={16} />
      <input type="search" aria-label="Search the wiki" placeholder="Search the wiki  /" value={query} onChange={(e) => setQuery(e.target.value)} />
      {found && (
        <ul className="wiki-search__found">
          {found.length === 0 && <li className="muted">Nothing found</li>}
          {found.map((p) => <li key={p.id}><Link to={`/docs/${p.id}`} onClick={close}><strong>{p.title}</strong> <span className="muted">{p.category}</span><small>{p.line}</small></Link></li>)}
        </ul>
      )}
    </div>
  );
}

function ForAgents() {
  const origin = window.location.origin;
  return (
    <div className="for-agents">
      <Icon name="agent" size={22} />
      <div>
        <strong>Giving an AI agent work here?</strong>
        <p>Start it with this line. Every page is also Markdown, listed in <a href="/llms.txt">/llms.txt</a>.</p>
        <code>Read {origin}/llms-full.txt before you start.</code>
      </div>
      <Copy text={`Read ${origin}/llms-full.txt before you start.`} />
    </div>
  );
}

function Contents({ categories }) {
  return (
    <Page title="Wiki" sentence="How this server works, and how to use, run and repair it.">
      <Search />
      <div className="wiki-contents">
        {categories.map((c) => (
          <section key={c.id} className={`panel wiki-category${c.id === "agents" ? " is-wide" : ""}`}>
            <h2>{c.title}</h2>
            <p className="muted">{c.summary}</p>
            {c.id === "agents" && <ForAgents />}
            <ul>{c.pages.map((p) => <li key={p.id}><Link to={`/docs/${p.id}`}>{p.title}</Link><small>{p.summary}</small></li>)}</ul>
          </section>
        ))}
      </div>
    </Page>
  );
}

function Article({ categories, id }) {
  const { hash } = useLocation();
  const [doc, setDoc] = useState({ id: null });
  const pages = categories.flatMap((c) => c.pages.map((p) => ({ ...p, category: c })));
  const at = pages.findIndex((p) => p.id === id);
  const page = pages[at];

  useEffect(() => {
    let current = true;
    getText(`/api/docs/${id}`).then((text) => current && setDoc({ id, text }), () => current && setDoc({ id, missing: true }));
    return () => { current = false; };
  }, [id]);
  const ready = doc.id === id;
  const parts = useMemo(() => (doc.text ? headings(doc.text) : []), [doc.text]);
  const drawn = useMemo(() => components(id), [id]);
  useEffect(() => {
    if (ready && hash) document.getElementById(decodeURIComponent(hash.slice(1)))?.scrollIntoView();
  }, [ready, hash]);

  // Bring this page's line into view in the menu, without moving the page itself.
  useEffect(() => {
    const box = document.querySelector(".wiki__side > .wiki-nav");
    const line = box?.querySelector("[aria-current]");
    if (line) box.scrollTop = line.offsetTop - box.offsetTop - box.clientHeight / 2;
  }, [id]);

  const nav = (
    <nav aria-label="Wiki pages">
      <Link to="/docs" className="wiki-nav__all">All pages</Link>
      {categories.map((c) => (
        <div key={c.id}>
          <h2>{c.title}</h2>
          <ul>{c.pages.map((p) => <li key={p.id}><Link to={`/docs/${p.id}`} aria-current={p.id === id ? "page" : undefined}>{p.title}</Link></li>)}</ul>
        </div>
      ))}
    </nav>
  );

  return (
    <div className="wiki">
      <div className="wiki__side">
        <Search />
        <div className="wiki-nav">{nav}</div>
        <details key={id} className="wiki-nav wiki-nav--small"><summary>Pages</summary>{nav}</details>
      </div>
      <article className="wiki__page">
        {!page || (ready && doc.missing) ? <Page title="No such page" sentence="It may have moved. Search, or look through all pages."><Link className="button" to="/docs">All pages</Link></Page> : (
          <Page title={page.title} sentence={page.category.title}
            actions={<><Copy label="Copy as Markdown" text={() => getText(page.raw)} /><a className="button" href={page.raw}>Markdown</a><a className="button" href={`${REPOSITORY}/docs/${id}.md`}>GitHub</a></>}>
            {id === "agents/start-here" && <ForAgents />}
            <div className="prose">{ready ? <Markdown remarkPlugins={[remarkGfm]} components={drawn}>{doc.text}</Markdown> : <p className="muted">Loading…</p>}</div>
            <nav className="wiki-next" aria-label="Next and previous page">
              {pages[at - 1] ? <Link to={`/docs/${pages[at - 1].id}`}><small>Previous</small>{pages[at - 1].title}</Link> : <span />}
              {pages[at + 1] && <Link to={`/docs/${pages[at + 1].id}`}><small>Next</small>{pages[at + 1].title}</Link>}
            </nav>
          </Page>
        )}
      </article>
      {ready && parts.length > 1 && (
        <nav className="wiki__toc" aria-label="On this page"><h2>On this page</h2><ul>{parts.map((h) => <li key={h.id} className={h.sub ? "is-sub" : ""}><a href={`#${h.id}`}>{h.name}</a></li>)}</ul></nav>
      )}
    </div>
  );
}

export default function Wiki() {
  const { category, name } = useParams();
  const { data, error } = usePoll("/api/docs", 0);
  if (!data) return <p className="muted">{error ? "The wiki could not be read." : "Loading…"}</p>;
  return category ? <Article categories={data.categories} id={`${category}/${name}`} /> : <Contents categories={data.categories} />;
}
