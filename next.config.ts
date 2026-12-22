import type { NextConfig } from "next";

const config: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  serverExternalPackages: ["ffmpeg-static", "ffprobe-static", "postgres"],
};

export default config;
