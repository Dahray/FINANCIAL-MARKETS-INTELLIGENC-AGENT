/** @type {import('next').NextConfig} */
const INTERNAL_API_ORIGIN =
  process.env.INTERNAL_API_ORIGIN || "http://127.0.0.1:8000";

const nextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  async rewrites() {
    return [
      {
        source: "/api/v1/:path*",
        destination: `${INTERNAL_API_ORIGIN}/api/v1/:path*`,
      },
      {
        source: "/backend-health",
        destination: `${INTERNAL_API_ORIGIN}/health`,
      },
    ];
  },
};

export default nextConfig;
