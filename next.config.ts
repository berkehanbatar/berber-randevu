import type { NextConfig } from "next";

// Nonce'suz CSP (node_modules/next/dist/docs/01-app/02-guides/content-security-policy.md "Without Nonces"):
// nonce sayfaları dinamik yapar, cacheComponents/önbellekle uyumsuz. Asıl kazanç: başka sitenin
// paneli çerçeveye alamaması (frame-ancestors), dış betik/form hedefi ve <base> kaçırma engeli.
// Dış kaynaklar: Turnstile (betik + iframe), berber fotoğrafları (Supabase Storage genel URL).
const gelistirme = process.env.NODE_ENV === "development";
const CSP = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${gelistirme ? " 'unsafe-eval'" : ""} https://challenges.cloudflare.com`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' blob: data: https://*.supabase.co",
  "font-src 'self'",
  `connect-src 'self' https://challenges.cloudflare.com${gelistirme ? " ws: wss:" : ""}`,
  "frame-src https://challenges.cloudflare.com",
  "worker-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
  "upgrade-insecure-requests",
].join("; ");

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  // Randevu yönetim bağlantısı jeton içerir: dış sitelere Referer ile sızmasın.
  // Aynı anahtar iki kuralda varsa sonraki geçerli olur (Next): genel kural önce, /randevu sonra.
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "Content-Security-Policy", value: CSP },
          { key: "X-Frame-Options", value: "DENY" }, // eski tarayıcılar için frame-ancestors karşılığı
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=()" },
          { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
        ],
      },
      {
        source: "/randevu/:path*",
        headers: [
          { key: "Referrer-Policy", value: "no-referrer" },
          { key: "X-Robots-Tag", value: "noindex" },
          { key: "Cache-Control", value: "no-store" },
        ],
      },
    ];
  },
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
