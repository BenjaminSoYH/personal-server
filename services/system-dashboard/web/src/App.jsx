import { lazy, Suspense, useEffect, useState } from "react";
import { Link, NavLink, Route, Routes, useLocation } from "react-router-dom";
import { usePoll } from "./hooks/usePoll.js";
import { useRemembered } from "./hooks/useRemembered.js";
import { useTheme } from "./hooks/useTheme.js";
import Icon from "./ui/Icon.jsx";
import Page from "./ui/Page.jsx";
import Home from "./pages/Home.jsx";
import Machine from "./pages/Machine.jsx";
import Networks from "./pages/Networks.jsx";
import Services from "./pages/Services.jsx";

const Wiki = lazy(() => import("./pages/Wiki.jsx")); // it brings the Markdown reader, which no other page needs

const PAGES = [
  { to: "/", name: "Home", icon: "home", end: true },
  { to: "/dashboard", name: "Machine", icon: "machine" },
  { to: "/services", name: "Services", icon: "services" },
  { to: "/networks", name: "Networks", icon: "networks" },
  { to: "/docs", name: "Wiki", icon: "wiki" },
];
const THEMES = { auto: ["auto", "Automatic"], light: ["sun", "Light"], dark: ["moon", "Dark"] };

export default function App() {
  const summary = usePoll("/api/summary", 15000);
  const [wide, setWide] = useRemembered("sidebar", true);
  const [drawer, setDrawer] = useState(false);
  const [theme, nextTheme] = useTheme();
  const { pathname } = useLocation();
  const [icon, themeName] = THEMES[theme];
  const alerts = summary.data?.alerts.length ?? 0;

  useEffect(() => { setDrawer(false); if (!window.location.hash) window.scrollTo(0, 0); }, [pathname]);
  useEffect(() => {
    const press = (event) => {
      if (event.ctrlKey || event.metaKey || event.altKey || event.target.closest("input,textarea,select")) return;
      if (event.key === "[") setWide(!wide);
      if (event.key === "Escape") setDrawer(false);
      if (event.key === "/") {
        const field = document.querySelector("main input[type=search]");
        if (field) { event.preventDefault(); field.focus(); }
      }
    };
    document.addEventListener("keydown", press);
    return () => document.removeEventListener("keydown", press);
  }, [wide, setWide]);

  const brand = <Link to="/" className="brand"><img src="/favicon.svg" alt="" width="26" height="26" /><span className="nav-word">lenovo-server</span></Link>;
  return (
    <div className={`frame${wide ? "" : " is-narrow"}${drawer ? " has-drawer" : ""}`}>
      <a className="skip" href="#main">Skip to the page</a>
      <div className="topbar">
        <button type="button" className="icon-button" aria-label="Menu" aria-expanded={drawer} onClick={() => setDrawer(!drawer)}><Icon name={drawer ? "close" : "menu"} size={22} /></button>
        {brand}
      </div>
      {drawer && <div className="shade" onClick={() => setDrawer(false)} />}
      <nav className="side" aria-label="Pages">
        {brand}
        {PAGES.map((p) => (
          <NavLink key={p.to} to={p.to} end={p.end} className="nav-item" title={wide ? undefined : p.name}>
            <Icon name={p.icon} /><span className="nav-word">{p.name}</span>
            {p.to === "/" && alerts > 0 && <span className="badge" aria-label={`${alerts} need attention`}>{alerts}</span>}
          </NavLink>
        ))}
        <div className="side__foot">
          {summary.error && <div className="lost" role="alert"><Icon name="alert" size={16} /><span className="nav-word">Not connected. Trying again.</span></div>}
          <button type="button" className="nav-item" onClick={nextTheme} title={`Colours: ${themeName}`} aria-label={`Colours: ${themeName}. Change`}><Icon name={icon} /><span className="nav-word">{themeName}</span></button>
          <button type="button" className="nav-item side__fold" onClick={() => setWide(!wide)} title="Show or hide the names ([)" aria-label={wide ? "Hide names" : "Show names"}><Icon name="side" /><span className="nav-word">Hide names</span></button>
        </div>
      </nav>
      <main id="main" tabIndex={-1}>
        <Suspense fallback={<p className="muted">Loading…</p>}>
          <Routes>
            <Route path="/" element={<Home summary={summary} />} />
            <Route path="/dashboard" element={<Machine />} />
            <Route path="/services" element={<Services />} />
            <Route path="/networks" element={<Networks />} />
            <Route path="/docs" element={<Wiki />} />
            <Route path="/docs/:category/:name" element={<Wiki />} />
            <Route path="*" element={<Page title="Nothing here" sentence="This address doesn't lead to a page."><Link className="button" to="/">Go to Home</Link></Page>} />
          </Routes>
        </Suspense>
      </main>
    </div>
  );
}
