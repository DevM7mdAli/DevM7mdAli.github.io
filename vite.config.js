import { fileURLToPath, URL } from "node:url";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [react()],
  // User/Org GitHub Pages is served at root, so base can remain '/'
  base: "/",
  resolve: {
    // `@/…` → `src/…`. Used by the CMS under src/manage; the landing page
    // keeps its relative imports.
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
});
