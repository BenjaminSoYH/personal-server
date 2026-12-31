import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// `npm run dev` serves the site with live reload on :5173 and asks a running dashboard for the data:
// the one on this computer (python -m dashboard --sample), or DASHBOARD=http://lenovo-server:8765.
const backend = { target: process.env.DASHBOARD ?? "http://127.0.0.1:8765", changeOrigin: true };

export default defineConfig({
  plugins: [react()],
  server: { proxy: { "/api": backend, "/llms": backend } },
});
