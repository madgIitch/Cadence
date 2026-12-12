import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  logging: { incomingRequests: { ignore: [/^\/api\/salud\/callback(?:\?|$)/] } },
  // @cadence/shared se publica como código TypeScript fuente dentro del monorepo.
  transpilePackages: ["@cadence/shared"],
};

export default nextConfig;
