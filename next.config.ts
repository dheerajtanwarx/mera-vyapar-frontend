import type { NextConfig } from "next";
import path from "path";

const nextConfig: NextConfig = {
  // A stray lockfile above this folder confuses Next's root inference
  outputFileTracingRoot: path.join(__dirname),
};

export default nextConfig;
