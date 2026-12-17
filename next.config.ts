import type { NextConfig } from "next";
import { assertReikiMasterReleasePreflight } from "./scripts/reiki-master-release-preflight.js";

assertReikiMasterReleasePreflight(process.env);

const nextConfig: NextConfig = {
  serverExternalPackages: ["stripe"],
  outputFileTracingIncludes: {
    "/api/client-intake/*": ["./public/fonts/intake/*.ttf"],
    "/api/client-intakes/*": ["./public/fonts/intake/*.ttf"],
    "/api/reiki-master/webhook": ["./public/fonts/intake/*.ttf", "./public/homepage-images/hand-logo.png"],
    "/api/reiki-master/bridge-webhook": ["./public/fonts/intake/*.ttf", "./public/homepage-images/hand-logo.png"],
    "/api/reiki-master/bridge": ["./public/fonts/intake/*.ttf", "./public/homepage-images/hand-logo.png"],
    "/api/reiki-master/agreement/pdf": ["./public/fonts/intake/*.ttf", "./public/homepage-images/hand-logo.png"],
    "/api/reiki-master/agreement/sample": ["./public/fonts/intake/*.ttf", "./public/homepage-images/hand-logo.png"],
    "/library/reiki-rising-fall-2026/materials/*": [
      "./src/content/reiki-rising-fall-2026/*.pdf",
    ],
  },
  async redirects() {
    return [
      { source: "/reiki-master-mentorship/:path*", destination: "/reiki-master-program/:path*", permanent: true },
      { source: "/library/reiki-master-mentorship/:path*", destination: "/library/reiki-master-program/:path*", permanent: true },
      {
        source: "/reiki-rising/ReikiLevel1TrainingFinalPDF.pdf",
        destination: "/reiki-rising/reiki-rising-level-one-outline-fall-2026.pdf",
        permanent: true,
      },
      {
        source: "/is-reiki-calling-you",
        destination: "/reiki-rising",
        permanent: true,
      },
    ];
  },
  async headers() {
    return [
      {
        source:
          "/:private(account|admin|checkout|event-attendance|forgot-password|library|login|reset-password)/:path*",
        headers: [
          {
            key: "X-Robots-Tag",
            value: "noindex, nofollow, noarchive",
          },
        ],
      },
      {
        source: "/(.*)",
        headers: [
          {
            key: "Strict-Transport-Security",
            value: "max-age=63072000; includeSubDomains; preload",
          },
          {
            key: "X-Content-Type-Options",
            value: "nosniff",
          },
          {
            key: "X-Frame-Options",
            value: "DENY",
          },
          {
            key: "Referrer-Policy",
            value: "strict-origin-when-cross-origin",
          },
          {
            key: "Permissions-Policy",
            value:
              "camera=(), microphone=(), geolocation=(), browsing-topics=()",
          },
        ],
      },
      ...["/client-intake/:path*", "/client-intakes/:path*", "/api/client-intake/:path*", "/api/client-intakes/:path*"].map((source) => ({
        source,
        headers: [
          { key: "Cache-Control", value: "private, no-store, max-age=0" },
          { key: "X-Robots-Tag", value: "noindex, nofollow, noarchive" },
          { key: "Referrer-Policy", value: "no-referrer" },
        ],
      })),
      ...["/portal-setup/:path*", "/create-password", "/reset-password", "/auth/:path*", "/reiki-master-program/inquire", "/reiki-master-program/enroll/:path*", "/reiki-master-program/bridge/:path*", "/reiki-master-program/questions", "/reiki-master-program/review/:path*", "/reiki-master-program/enrollment-terms", "/reiki-master-program/application-help", "/reiki-master-program/payment-help", "/reiki-master-program/enrollment-status", "/reiki-master-program/bridge-status", "/api/reiki-master/:path*", "/admin/reiki-master/:path*", "/admin/reiki-master-bridge/:path*", "/admin/reiki-master-payment-care/:path*", "/account/reiki-master-payments"].map((source) => ({
        source,
        headers: [
          { key: "Cache-Control", value: "private, no-store, max-age=0" },
          { key: "X-Robots-Tag", value: "noindex, nofollow, noarchive" },
          // Preserve the native same-origin POST Origin while suppressing
          // private path referrers to other websites.
          { key: "Referrer-Policy", value: "same-origin" },
        ],
      })),
      {
        // Native POST forms need their real Origin for the strict admin checks.
        // This page has no client records, and no referrer is sent off-site.
        source: "/client-intakes/automation",
        headers: [{ key: "Referrer-Policy", value: "same-origin" }],
      },
    ];
  },
};

export default nextConfig;
