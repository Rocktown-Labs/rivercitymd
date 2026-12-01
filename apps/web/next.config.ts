import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import type { NextConfig } from "next";

const workspaceRoot = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const isDev = process.env.NODE_ENV !== "production";

const contentSecurityPolicy = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ""} https://*.stripe.com https://*.link.com https://clerk.rivercitymd.com https://*.clerk.accounts.dev https://challenges.cloudflare.com https://va.vercel-scripts.com https://*.radar.io`,
  "style-src 'self' 'unsafe-inline' https://*.radar.io https://fonts.googleapis.com",
  "img-src 'self' data: blob: https://*.stripe.com https://*.link.com https://img.clerk.com https://clerk.rivercitymd.com https://*.clerk.accounts.dev https://*.r2.cloudflarestorage.com https://*.r2.dev https://*.convex.cloud https://*.radar.io",
  "font-src 'self' data: https://fonts.gstatic.com https://*.radar.io",
  "connect-src 'self' https://*.stripe.com https://*.link.com https://clerk.rivercitymd.com https://*.clerk.accounts.dev https://*.convex.cloud wss://*.convex.cloud https://*.convex.site https://*.radar.io https://*.r2.cloudflarestorage.com https://va.vercel-scripts.com https://vitals.vercel-insights.com",
  "frame-src 'self' https://*.stripe.com https://*.link.com https://clerk.rivercitymd.com https://*.clerk.accounts.dev https://challenges.cloudflare.com",
  "worker-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self' https://checkout.stripe.com https://billing.stripe.com https://invoice.stripe.com",
  "frame-ancestors 'self'",
].join("; ");

const nextConfig: NextConfig = {
  transpilePackages: ["@rivercitymd/backend", "@rivercitymd/env"],
  turbopack: {
    root: workspaceRoot,
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          {
            key: "Content-Security-Policy",
            value: contentSecurityPolicy,
          },
          {
            key: "X-Content-Type-Options",
            value: "nosniff",
          },
          {
            key: "Referrer-Policy",
            value: "strict-origin-when-cross-origin",
          },
        ],
      },
    ];
  },
  async redirects() {
    return [
      {
        source: "/:path*",
        has: [{ type: "host", value: "rivercitymd.vercel.app" }],
        destination: "https://www.rivercitymd.com/:path*",
        permanent: true,
      },
    ];
  },
  images: {
    formats: ["image/avif", "image/webp"],
    deviceSizes: [640, 750, 828, 1080, 1200, 1920, 2048, 3840],
    imageSizes: [16, 32, 48, 64, 96, 128, 256, 384],
  },
};

export default nextConfig;
