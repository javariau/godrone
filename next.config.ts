import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Dev server behind the preview gateway gets a different Host header.
  allowedDevOrigins: ["*"],
  async rewrites() {
    // Local Supabase-compatible shim is only active when real Supabase env is absent.
    if (!process.env.SUPABASE_URL) {
      return [
        { source: "/supabase/:path*", destination: "http://127.0.0.1:54321/v1/:path*" },
      ];
    }
    return [];
  },
};

export default nextConfig;
