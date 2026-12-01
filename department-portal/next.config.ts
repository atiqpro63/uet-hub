import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  // The Streamlit app has a separate lockfile at the repository root; trace
  // this deployment from the department portal's own Vercel root directory.
  outputFileTracingRoot: process.cwd(),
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
