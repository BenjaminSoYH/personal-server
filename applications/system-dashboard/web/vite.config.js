import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// `npm run dev` serves the UI with hot reload on :5173 and forwards API calls to the
// running Python backend. `npm run build` writes web/dist/, which server.py serves.
const backend = "http://127.0.0.1:8765";

export default defineConfig({
  plugins: [react()],
  server: {
    proxy: { "/api": backend, "/files": backend },
  },
});
