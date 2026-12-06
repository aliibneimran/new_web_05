import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Prisma engine binaries must not be bundled by the server build (Vercel-safe)
  serverExternalPackages: ["@prisma/client"],
  // Self-contained server output — required for container/cloud deploys.
  // Also works on Vercel (Vercel handles the build output itself).
  output: "standalone",
  images: {
    remotePatterns: [
      // Supabase Storage public bucket (media) — project hosts vary, allow any supabase host
      { protocol: "https", hostname: "**.supabase.co", pathname: "/storage/v1/object/public/**" },
      { protocol: "https", hostname: "**.supabase.in", pathname: "/storage/v1/object/public/**" },
      { protocol: "https", hostname: "**.supabase.com", pathname: "/storage/v1/object/public/**" },
    ],
    formats: ["image/avif", "image/webp"],
  },
  poweredByHeader: false,
  reactStrictMode: true,
};

export default nextConfig;
