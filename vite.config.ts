import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes("node_modules/react") || id.includes("node_modules/react-dom")) {
            return "vendor-react";
          }
          if (id.includes("node_modules/lucide-react")) {
            return "vendor-icons";
          }
          if (
            id.includes("/src/industry/localizedData") ||
            id.includes("/src/industry/archiveLocalizedData") ||
            id.includes("/src/lib/i18n")
          ) {
            return "data-i18n";
          }
          if (
            id.includes("/src/industry/merch") ||
            id.includes("/src/industry/offlineEvents") ||
            id.includes("/src/industry/officialSnapshot")
          ) {
            return "data-catalog";
          }
        },
      },
    },
  },
  server: {
    port: 5173,
    host: "127.0.0.1",
    proxy: {
      "/api/hoyoverse": {
        target: "https://sg-public-api-static.hoyoverse.com",
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/api\/hoyoverse/, ""),
      },
    },
  },
});
