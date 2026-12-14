import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Cache Components: static shell prerenders, request-time data streams in behind <Suspense>.
  cacheComponents: true,
  partialPrefetching: true,
  poweredByHeader: false,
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
