import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /** Built to plain files in `out/`, which the FastAPI backend serves directly. */
  output: "export",
  /** The image optimiser needs a Node server, which a static export does not have. */
  images: { unoptimized: true },
};

export default nextConfig;
