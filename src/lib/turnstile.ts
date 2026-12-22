import "server-only";
import { headers } from "next/headers";
import { SITE_ADRESI } from "@/lib/site";

// Cloudflare'in her zaman geçen test anahtarı; yalnız geliştirmede kullanılır.
const TEST_GIZLI = "1x0000000000000000000000000000000AA";

// Jeton yalnız bu sitede ve beklenen formda (action) çözülmüşse geçer: başka sitede ya da puan
// formunda çözülen jeton randevuda kullanılamaz. Test anahtarı hostname/action döndürmediği için
// bu iki kontrol yalnız gerçek anahtarla yapılır.
export async function turnstileDogrula(jeton: string | undefined, action?: "randevu" | "puan" | "kayit"): Promise<boolean> {
  let gizli = process.env.TURNSTILE_SECRET_KEY;
  if (!gizli) {
    if (process.env.NODE_ENV === "production") return false; // canlıda anahtarsız geçirme
    gizli = TEST_GIZLI;
  }
  if (!jeton || jeton.length > 2048) return false;
  try {
    const govde = new URLSearchParams({ secret: gizli, response: jeton });
    const ip = (await headers()).get("cf-connecting-ip");
    if (ip) govde.set("remoteip", ip);
    const yanit = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
      method: "POST",
      body: govde,
      cache: "no-store",
    });
    const sonuc = (await yanit.json()) as { success?: boolean; hostname?: string; action?: string };
    if (sonuc.success !== true) return false;
    if (gizli === TEST_GIZLI) return true;
    const site = new URL(SITE_ADRESI).hostname;
    const hostTamam = sonuc.hostname === site || sonuc.hostname === `www.${site}`;
    const eylemTamam = !action || sonuc.action === action;
    if (!hostTamam || !eylemTamam) {
      console.warn("turnstile reddedildi", { hostname: sonuc.hostname, action: sonuc.action, beklenen: action });
      return false;
    }
    return true;
  } catch {
    return false;
  }
}
