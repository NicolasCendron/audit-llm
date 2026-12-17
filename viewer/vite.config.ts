import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { viteSingleFile } from "vite-plugin-singlefile";
import { auditData } from "./plugins/auditData.ts";

const HERE = fileURLToPath(new URL(".", import.meta.url));

export default defineConfig({
  base: "./",
  publicDir: false,
  plugins: [
    react(),
    // Datos del experimento leídos en su sitio (sin copias): results/, projects/ y presentation/ viven dentro de viewer/.
    auditData({
      results: resolve(HERE, "results"),
      projects: resolve(HERE, "projects"),
      presentation: resolve(HERE, "presentation"),
    }),
    viteSingleFile(),
  ],
  server: {
    // Los clones de projects/ son grandes: no vigilar su historial de git.
    watch: { ignored: ["**/projects/*/.git/**"] },
  },
  build: {
    // dist/index.html autocontenido (JS, CSS, datos, código y figuras incrustados): se abre con doble clic.
    outDir: resolve(HERE, "dist"),
    emptyOutDir: true,
    chunkSizeWarningLimit: 8000,
  },
});
