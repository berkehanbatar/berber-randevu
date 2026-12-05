import { defineConfig } from "vite";
import vinext from "vinext";
import { cloudflare } from "@cloudflare/vite-plugin";

export default defineConfig({
  plugins: [
    // Önbellek bellekte (izolat başına, LRU). KV kaldırıldı: ücretsiz KV günde 1000 yazımla sınırlı,
    // her önbellek yenilemesi ve sayfa ISR'si bir yazım; 2026-12-05'te sınır doldu. Bellekte yazım
    // sınırı yok, maliyet 0. Yan etki: panel kaydı (updateTag) yalnız o izolatı hemen yeniler;
    // diğer izolatlar cacheLife süresi (dakikalar) dolunca yenilenir.
    vinext(),
    cloudflare({
      viteEnvironment: {
        name: "rsc",
        childEnvironments: ["ssr"],
      },
    }),
  ],
});
