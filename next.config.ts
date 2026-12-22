import type { NextConfig } from "next";

const config: NextConfig = {
  reactStrictMode: true,
  // Lets two dev servers or a build and a dev server run side by side.
  distDir: process.env.NEXT_DIST_DIR || ".next",
  poweredByHeader: false,
  serverExternalPackages: ["ffmpeg-static", "ffprobe-static", "postgres"],
};

export default config;
