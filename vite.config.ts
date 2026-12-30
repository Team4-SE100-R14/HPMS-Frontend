import { defineConfig } from "vitest/config";
import { loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { fileURLToPath, URL } from "node:url";

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");
  const proxyTarget = env.VITE_DEV_PROXY_TARGET || "http://localhost:8080";

  return {
    plugins: [react(), tailwindcss()],
    resolve: {
      alias: {
        "@": fileURLToPath(new URL("./src", import.meta.url)),
      },
    },
    server: {
      proxy: {
        "/api": {
          target: proxyTarget,
          changeOrigin: true,
        },
      },
    },
    test: {
      environment: "node",
      include: ["src/**/*.test.ts", "src/**/*.test.tsx"],
      coverage: {
        provider: "v8",
        reporter: ["text", "html", "lcov"],
        include: [
          "src/utils/**/*.{ts,tsx}",
          "src/services/**/*.{ts,tsx}",
          "src/hooks/**/*.{ts,tsx}",
          "src/contexts/**/*.{ts,tsx}",
          "src/router/**/*.{ts,tsx}",
        ],
        exclude: ["src/**/*.test.{ts,tsx}", "src/types/**", "src/main.tsx"],
        thresholds: {
          lines: 85,
        },
      },
    },
  };
});
