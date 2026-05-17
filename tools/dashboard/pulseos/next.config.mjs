/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // ESLint is not part of the MVP dependency set — skip it during builds.
  eslint: { ignoreDuringBuilds: true },
};

export default nextConfig;
