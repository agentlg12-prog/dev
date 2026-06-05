import { defineConfig } from "vite";
import react from "@vitejs/plugin-react-swc";
import path from "path";
import { componentTagger } from "lovable-tagger";
import { VitePWA } from "vite-plugin-pwa";
import { ViteImageOptimizer } from "vite-plugin-image-optimizer";

// https://vitejs.dev/config/
export default defineConfig(({ mode }) => ({
  server: {
    host: "::",
    port: 8080,
    hmr: {
      overlay: false,
    },
  },
  plugins: [
    react(),
    mode === "development" && componentTagger(),
    ViteImageOptimizer({
      logStats: false,
      cache: false,
      cacheLocation: undefined,
      png: { quality: 65 },
      jpeg: { quality: 65 },
      webp: { quality: 65 },
      avif: { quality: 50 },
    }),
    VitePWA({
      registerType: "autoUpdate",
      includeAssets: ["favicon.ico", "icons/icon-192.svg", "icons/icon-512.svg"],
      manifest: {
        name: "RE-KEY — Zero Waste Marketplace",
        short_name: "RE-KEY",
        description: "Scambia oggetti inutilizzati con chiavi. Zero waste, massimo valore.",
        theme_color: "#0F172A",
        background_color: "#0F172A",
        display: "standalone",
        orientation: "portrait",
        start_url: "/",
        categories: ["shopping", "lifestyle"],
        icons: [
          {
            src: "/icons/icon-192.svg",
            sizes: "192x192",
            type: "image/svg+xml",
            purpose: "any maskable",
          },
          {
            src: "/icons/icon-512.svg",
            sizes: "512x512",
            type: "image/svg+xml",
            purpose: "any maskable",
          },
        ],
      },
      workbox: {
        globPatterns: ["**/*.{js,css,html,ico,svg,woff2}"],
        runtimeCaching: [
          {
            urlPattern: /^https:\/\/re-token\.app\/.*/i,
            handler: "NetworkFirst",
            options: {
              cacheName: "re-token-cache",
              expiration: { maxEntries: 100, maxAgeSeconds: 60 * 60 * 24 },
            },
          },
        ],
      },
    }),
  ].filter(Boolean),
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
    dedupe: ["react", "react-dom", "react/jsx-runtime", "react/jsx-dev-runtime", "@tanstack/react-query", "@tanstack/query-core"],
  },
  build: {
    rollupOptions: {
      output: {
        // Keep the React/router framework in a stable, separately-cached chunk so
        // app-code updates (frequent, PWA autoUpdate) don't bust the framework cache.
        // Heavy feature libs (leaflet/recharts/stripe) are split automatically by the
        // route-level React.lazy boundaries that import them.
        manualChunks(id) {
          if (
            /[\\/]node_modules[\\/](react|react-dom|react-router|react-router-dom|scheduler)[\\/]/.test(id)
          ) {
            return "react-vendor";
          }
        },
      },
    },
  },
}));
