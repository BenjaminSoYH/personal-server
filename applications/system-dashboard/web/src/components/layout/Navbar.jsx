import { Link, NavLink } from "react-router-dom";
import { usePoll } from "../../hooks/usePoll.js";
import { useNow } from "../../hooks/useNow.js";
import StatusDot from "../ui/StatusDot.jsx";
import ThemeToggle from "../ui/ThemeToggle.jsx";
import "./Navbar.css";

// Pages shown in the navbar, in order. Add a page here and in App.jsx.
export const PAGES = [
  { to: "/", label: "Home", end: true },
  { to: "/dashboard", label: "Dashboard" },
  { to: "/services", label: "Services" },
  { to: "/networks", label: "Networks" },
  { to: "/docs", label: "Wiki" },
];

export default function Navbar() {
  const ping = usePoll("/api/stats", 10000);
  const now = useNow(5000);
  const online = ping.lastOk && now - ping.lastOk < 25000;

  return (
    <header className="navbar">
      <div className="navbar__inner">
        <ThemeToggle />
        <Link to="/" className="navbar__brand">
          <img src="/favicon.svg" alt="" width="22" height="22" />
          <span>lenovo-server</span>
        </Link>
        <nav className="navbar__links">
          {PAGES.map((p) => (
            <NavLink key={p.to} to={p.to} end={p.end} className="navbar__link">
              {p.label}
            </NavLink>
          ))}
        </nav>
        <span className="navbar__status" title={online ? "The server is answering" : "No answer from the server"}>
          <StatusDot state={ping.lastOk ? (online ? "on" : "off") : "unknown"} />
          <span className="navbar__status-text">{ping.lastOk ? (online ? "online" : "offline") : "connecting…"}</span>
        </span>
      </div>
    </header>
  );
}
