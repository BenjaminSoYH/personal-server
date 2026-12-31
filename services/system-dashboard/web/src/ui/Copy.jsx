import { useState } from "react";
import Icon from "./Icon.jsx";

/** Copies `text()` or `text`. Plain http over the tailnet has no clipboard API, so it falls back to a hidden field. */
export default function Copy({ text, label = "Copy", className = "button" }) {
  const [said, setSaid] = useState(null);
  const copy = async () => {
    const value = typeof text === "function" ? await text() : text;
    let done = false;
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(value);
        done = true;
      }
    } catch { /* use the field */ }
    if (!done) {
      const field = document.createElement("textarea");
      field.value = value;
      field.style.position = "fixed";
      field.style.opacity = "0";
      document.body.appendChild(field);
      field.select();
      done = document.execCommand("copy");
      field.remove();
    }
    setSaid(done ? "Copied" : "Could not copy");
    setTimeout(() => setSaid(null), 1400);
  };
  return <button type="button" className={className} onClick={copy}><Icon name={said === "Copied" ? "check" : "copy"} size={15} /><span aria-live="polite">{said ?? label}</span></button>;
}
