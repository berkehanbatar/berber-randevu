import "server-only";

// Cloudflare'in her zaman geçen test anahtarı; yalnız geliştirmede kullanılır.
const TEST_GIZLI = "1x0000000000000000000000000000000AA";

export async function turnstileDogrula(jeton: string | undefined): Promise<boolean> {
  let gizli = process.env.TURNSTILE_SECRET_KEY;
  if (!gizli) {
    if (process.env.NODE_ENV === "production") return false; // canlıda anahtarsız geçirme
    gizli = TEST_GIZLI;
  }
  if (!jeton || jeton.length > 2048) return false;
  try {
    const yanit = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
      method: "POST",
      body: new URLSearchParams({ secret: gizli, response: jeton }),
      cache: "no-store",
    });
    const sonuc = (await yanit.json()) as { success?: boolean };
    return sonuc.success === true;
  } catch {
    return false;
  }
}
