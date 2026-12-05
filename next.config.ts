import type { NextConfig } from "next";

// Nonce'suz CSP (node_modules/next/dist/docs/01-app/02-guides/content-security-policy.md "Without Nonces"):
// nonce sayfaları dinamik yapar, cacheComponents/önbellekle uyumsuz. Asıl kazanç: başka sitenin
// paneli çerçeveye alamaması (frame-ancestors), dış betik/form hedefi ve <base> kaçırma engeli.
// Dış kaynaklar: Turnstile (betik + iframe), berber fotoğrafları (Supabase Storage genel URL),
// Cloudflare Web Analytics (çerezsiz sayaç: betik static.cloudflareinsights.com, gönderim cloudflareinsights.com).
const gelistirme = process.env.NODE_ENV === "development";
const CSP = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${gelistirme ? " 'unsafe-eval'" : ""} https://challenges.cloudflare.com https://static.cloudflareinsights.com`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' blob: data: https://*.supabase.co",
  "font-src 'self'",
  `connect-src 'self' https://challenges.cloudflare.com https://cloudflareinsights.com${gelistirme ? " ws: wss:" : ""}`,
  "frame-src https://challenges.cloudflare.com",
  "worker-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
  "upgrade-insecure-requests",
].join("; ");

// Dinamik sayfada metadata (title, description, canonical, og:*) body'ye akıtılır; listedeki botlara
// <head> içinde, beklenerek verilir. Ayar varsayılan listeyi EZER: Next'in listesi
// (next/dist/esm/shared/lib/router/utils/html-bots.js) aynen + JS çalıştırmayan yapay zekâ
// tarayıcıları (AEO: ChatGPT, Claude, Perplexity vb.) + Googlebot (JS çalıştırsa da head garanti olsun).
const VARSAYILAN_BOTLAR = String.raw`[\w-]+-Google|Google-[\w-]+|Chrome-Lighthouse|Slurp|DuckDuckBot|baiduspider|yandex|sogou|bitlybot|tumblr|vkShare|quora link preview|redditbot|ia_archiver|Bingbot|BingPreview|applebot|facebookexternalhit|facebookcatalog|Twitterbot|LinkedInBot|Slackbot|Discordbot|WhatsApp|SkypeUriPreview|Yeti|googleweblight`;
const YZ_BOTLARI =
  "Googlebot|GPTBot|OAI-SearchBot|ChatGPT-User|ClaudeBot|Claude-User|Claude-SearchBot|anthropic-ai|PerplexityBot|Perplexity-User|CCBot|Amazonbot|meta-externalagent|Bytespider|cohere-ai|DuckAssistBot|MistralAI-User|YouBot|TelegramBot";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  htmlLimitedBots: new RegExp(`${VARSAYILAN_BOTLAR}|${YZ_BOTLARI}`, "i"),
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
