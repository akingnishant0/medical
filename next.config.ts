import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  // Old guide pages were removed (Dec 2026). Send old links to the features page.
  async redirects() {
    return [
      { source: "/fsda-order", destination: "/features", permanent: true },
      { source: "/guides", destination: "/features", permanent: true },
      { source: "/guides/:slug", destination: "/features", permanent: true },
    ];
  },
  // Security headers on every route. Nothing in the app is shown inside an
  // iframe (custom domains use a rewrite in src/proxy.ts), so DENY is safe.
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Frame-Options", value: "DENY" },
          { key: "X-Content-Type-Options", value: "nosniff" },
        ],
      },
    ];
  },
  partialPrefetching: true,
  images: {
    formats: ["image/avif", "image/webp"],
    // Documented allowlist of trusted image hosts (never wildcard **)
    remotePatterns: [
      { protocol: "https", hostname: "*.supabase.co" },
      { protocol: "https", hostname: "*.supabase.in" },
      { protocol: "https", hostname: "images.unsplash.com" },
      { protocol: "https", hostname: "upload.wikimedia.org" },
      { protocol: "https", hostname: "tile.openstreetmap.org" },
    ],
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
