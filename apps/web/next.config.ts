import "@bucherstellung/env/web";
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  // Forward large narrated project transfers intact. Each importer enforces its own limits.
  experimental: { proxyClientMaxBodySize: "96mb" },
  serverExternalPackages: ["ws"],
  typedRoutes: true,
  reactCompiler: true,
};

export default nextConfig;
