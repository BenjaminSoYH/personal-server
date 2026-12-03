import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import { applyTheme, initialMode } from "./theme/applyTheme.js";
import App from "./App.jsx";
import "./styles/base.css";

applyTheme(initialMode()); // before the first paint, so there's no flash of the wrong mode

createRoot(document.getElementById("root")).render(
  <StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </StrictMode>,
);
