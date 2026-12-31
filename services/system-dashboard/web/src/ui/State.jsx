import Icon from "./Icon.jsx";

// state -> [tone, icon, word]. A state is always an icon and a word, never a colour alone.
const STATES = {
  online: ["good", "check", "Works"],
  running: ["good", "check", "Running"],
  healthy: ["good", "check", "Healthy"],
  offline: ["bad", "alert", "Doesn't answer"],
  unhealthy: ["bad", "alert", "Unhealthy"],
  failed: ["bad", "alert", "Failed"],
  "auto-restart": ["bad", "alert", "Keeps stopping"],
  exited: ["idle", "check", "Finished"],
  stopped: ["idle", "stop", "Stopped"],
  missing: ["idle", "later", "Not installed"],
  unknown: ["idle", "later", "Unknown"],
  ok: ["good", "check", "All well"],
  warning: ["warn", "alert", "Warning"],
  critical: ["bad", "alert", "Critical"],
};

export function StateIcon({ state }) {
  const [tone, icon] = STATES[state] ?? ["idle", "later"];
  return <span className={`state-icon ${tone}`}><Icon name={icon} size={14} /></span>;
}

export default function State({ state, word }) {
  const [tone, , name] = STATES[state] ?? ["idle", "later", state];
  return <span className={`state ${tone}`}><StateIcon state={state} />{word ?? name}</span>;
}

/** What to show for an app: its health when it runs and has one, else its systemd state. */
export const appState = (app) => (app.state === "running" && app.health ? app.health : app.state);
