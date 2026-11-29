import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  transpilePackages: ["@docmem/api-client", "@docmem/shared-types"],
  // Dev server only: let phones and tablets load the app's dev assets and hot
  // reload over the local network or through an HTTPS tunnel.
  allowedDevOrigins: [
    "192.168.*.*",
    "10.*.*.*",
    "*.local",
    "*.trycloudflare.com",
    "*.ngrok-free.app",
    "**.devtunnels.ms", // VS Code port forwarding
    "**.pinggy.link",
  ],
  async headers() {
    return [
      {
        // The worker must never be served from HTTP cache, or updates stall.
        source: "/sw.js",
        headers: [
          { key: "Content-Type", value: "application/javascript; charset=utf-8" },
          { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
          { key: "Content-Security-Policy", value: "default-src 'self'; script-src 'self'" },
        ],
      },
    ];
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
