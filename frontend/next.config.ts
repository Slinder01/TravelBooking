import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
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
