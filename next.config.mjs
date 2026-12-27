/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // pdf-parse and mammoth are CommonJS libs used only on the server.
  // Keep them external so Next does not try to bundle them into route handlers.
  serverExternalPackages: [
    "pdf-parse",
    "mammoth",
    "read-excel-file",
    "playwright-core",
    "@sparticuz/chromium",
  ],
  // next/image isn't used, so don't expose its optimizer endpoint.
  images: { unoptimized: true },
  poweredByHeader: false,
  async headers() {
    // Stop other sites framing the dashboard (clickjacking).
    return [
      "/admin/:path*",
      "/login",
      "/signup",
      "/verify",
      "/forgot-password",
      "/reset-password",
    ].map((source) => ({
      source,
      headers: [{ key: "X-Frame-Options", value: "DENY" }],
    }));
  },
};

export default nextConfig;
