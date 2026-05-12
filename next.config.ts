import type { NextConfig } from "next";
import * as path from "node:path";

const nextConfig: NextConfig = {
  // The workspace contains other unrelated package-lock.json files; pin Turbopack's
  // root to this app's directory so module resolution + dev path detection work.
  turbopack: {
    root: path.resolve(__dirname),
  },
};

export default nextConfig;
