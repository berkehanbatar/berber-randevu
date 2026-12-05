// vinext veri önbelleği adaptörü: izolat başına bellek (LRU), dış depo yok, maliyet 0.
// vite.config.ts'de açıkça bildirilir; vinext-cloudflare deploy adaptörsüz ISR'yi reddeder.
import { MemoryCacheHandler } from "vinext/shims/cache-handler";

export default function bellekOnbellek() {
  return new MemoryCacheHandler();
}
