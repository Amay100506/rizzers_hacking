import path from "path";
import type { NextConfig } from "next";

const isGithubPages = process.env.GITHUB_PAGES === "true";
const isNetlify = process.env.NETLIFY === "true";

const nextConfig: NextConfig = {
  output: isGithubPages ? "export" : isNetlify ? undefined : "standalone",
  basePath: isGithubPages ? "/rizzers_hacking" : undefined,
  images: isGithubPages ? { unoptimized: true } : undefined,
  outputFileTracingRoot: path.join(__dirname),
  devIndicators: false,
};

export default nextConfig;
