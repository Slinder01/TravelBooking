import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  agentRules: false, // Keep agent instructions in the repository root.
  images: {
    qualities: [75, 92],
    remotePatterns: [
      {
        protocol: "https",
        hostname: "images.unsplash.com",
      },
    ],
  },
  async rewrites() {
    const backendBase = process.env.BACKEND_URL || "http://localhost:3001";
    return [
    {
      source: "/api/:path*",
      destination: `${backendBase}/api/:path*`,
    },
    {
      source: "/uploads/:path*",
      destination: `${backendBase}/uploads/:path*`,
    },
  ];
  
  },
  async headers() {
    const immutableCache = [
      { key: "Cache-Control", value: "public, max-age=31536000, immutable" },
    ];
    return [
      { source: "/models/:path*", headers: immutableCache },
      { source: "/textures/:path*", headers: immutableCache },
      { source: "/draco/:path*", headers: immutableCache },
      { source: "/images/:path*", headers: immutableCache },
    ];
  },
  cacheComponents: true,
  partialPrefetching: true,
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
