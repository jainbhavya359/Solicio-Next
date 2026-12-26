import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  turbopack: {
    root: __dirname,
  },
  serverExternalPackages: ["@tracedock-dev/core", "@tracedock-dev/node", "@tracedock-dev/nextjs"]
};

export default nextConfig;
