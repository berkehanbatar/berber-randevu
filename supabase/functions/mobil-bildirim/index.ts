// iPhone uygulamasının bildirimlerini APNs'e gönderir (Supabase Edge Function, Deno).
// Çağıran: veritabanı (migration 58, pg_net). Yetki: x-mobil-anahtar başlığı = MOBIL_BILDIRIM_ANAHTARI.
// Kime ne gideceğine yalnız veritabanı karar verir (mobil_isler_al); burada karar yok.
// Gizliler: APNS_ANAHTAR (.p8 içeriği), APNS_ANAHTAR_ID, APNS_TAKIM_ID, MOBIL_BILDIRIM_ANAHTARI.
// Yayın: supabase functions deploy mobil-bildirim --no-verify-jwt   (adımlar: mobil/YAYIN.md)
import { type Bildirim, type CanliIs, type ApnsIstegi, bildirimIstegi, canliIstegi, yanitSinifi } from "./icerik.ts";

declare const Deno: { env: { get(ad: string): string | undefined }; serve(f: (r: Request) => Promise<Response>): void };

const PAKET = Deno.env.get("APNS_PAKET") ?? "com.kuaforrandevun.panel";
const SUNUCU = { production: "https://api.push.apple.com", sandbox: "https://api.sandbox.push.apple.com" } as const;

const b64url = (b: ArrayBuffer | Uint8Array | string) => {
  const d = typeof b === "string" ? new TextEncoder().encode(b) : new Uint8Array(b as ArrayBuffer);
  return btoa(String.fromCharCode(...d)).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");
};

// Sağlayıcı jetonu en çok 60 dakika geçerli; Apple 20 dakikadan sık yenilenmesini istemez.
let jeton: { deger: string; an: number } | null = null;
async function apnsJetonu(): Promise<string> {
  if (jeton && Date.now() - jeton.an < 45 * 60_000) return jeton.deger;
  const pem = Deno.env.get("APNS_ANAHTAR") ?? "";
  const kid = Deno.env.get("APNS_ANAHTAR_ID");
  const iss = Deno.env.get("APNS_TAKIM_ID");
  if (!pem || !kid || !iss) throw new Error("APNS_AYARI_EKSIK");
  const ham = pem.replace(/-----[^-]+-----/g, "").replace(/\\n|\s/g, "");
  const der = Uint8Array.from(atob(ham), (c) => c.charCodeAt(0));
  const anahtar = await crypto.subtle.importKey("pkcs8", der, { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
  const govde = `${b64url(JSON.stringify({ alg: "ES256", kid }))}.${b64url(JSON.stringify({ iss, iat: Math.floor(Date.now() / 1000) }))}`;
  const imza = await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, anahtar, new TextEncoder().encode(govde));
  jeton = { deger: `${govde}.${b64url(imza)}`, an: Date.now() };
  return jeton.deger;
}

async function gonder(ortam: "production" | "sandbox", token: string, i: ApnsIstegi) {
  try {
    const r = await fetch(`${SUNUCU[ortam]}/3/device/${token}`, {
      method: "POST",
      headers: { ...i.basliklar, authorization: `bearer ${await apnsJetonu()}`, "content-type": "application/json" },
      body: JSON.stringify(i.govde),
      signal: AbortSignal.timeout(10_000),
    });
    const metin = await r.text();
    const neden = metin ? (JSON.parse(metin) as { reason?: string }).reason : undefined;
    if (neden === "ExpiredProviderToken") jeton = null;
    const sinif = yanitSinifi(r.status, neden);
    // Kayda cihaz adresi yazılmaz, yalnız hata nedeni.
    if (sinif !== "tamam") console.error("[apns]", r.status, neden ?? "");
    return sinif;
  } catch (e) {
    if (e instanceof Error && e.message === "APNS_AYARI_EKSIK") throw e;
    console.error("[apns] bağlantı", e instanceof Error ? e.name : typeof e);
    return "gecici" as const;
  }
}

async function rpc(ad: string, govde: unknown) {
  const anahtar = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const r = await fetch(`${Deno.env.get("SUPABASE_URL")}/rest/v1/rpc/${ad}`, {
    method: "POST",
    headers: { apikey: anahtar, authorization: `Bearer ${anahtar}`, "content-type": "application/json" },
    body: JSON.stringify(govde),
    signal: AbortSignal.timeout(10_000),
  });
  if (!r.ok) throw new Error(`${ad}: ${r.status}`);
  return r.status === 204 ? null : await r.json().catch(() => null);
}

// Uzunluk sızdırmayan karşılaştırma: iki tarafın özeti kıyaslanır.
async function ayni(a: string, b: string) {
  const oz = async (s: string) => new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)));
  const [x, y] = await Promise.all([oz(a), oz(b)]);
  return x.reduce((f, v, i) => f | (v ^ y[i]!), 0) === 0;
}

Deno.serve(async (req) => {
  const beklenen = Deno.env.get("MOBIL_BILDIRIM_ANAHTARI");
  const gelen = req.headers.get("x-mobil-anahtar");
  if (req.method !== "POST" || !beklenen || !gelen || !(await ayni(gelen, beklenen))) {
    return new Response("yetki", { status: 401 });
  }
  // Ayar eksikse işler hiç alınmaz (kuyrukta bekler, 1 saat sonra düşer).
  try {
    await apnsJetonu();
  } catch {
    console.error("[apns] ayar eksik ya da anahtar okunamadı");
    return new Response("ayar", { status: 503 });
  }

  const isler = (await rpc("mobil_isler_al", {})) as { kutu: number[]; bildirimler: Bildirim[]; canli: CanliIs[] };
  const tekrar = new Set<number>();
  const gecersiz = new Set<string>();
  const canliKapali: string[] = [];
  const baslatHata: string[] = [];
  const baslatGecersiz: string[] = [];
  const canliTekrar: { cihaz: string; token: string }[] = [];
  const hatirlatTekrar: { cihaz: string; randevu: string }[] = [];

  await Promise.all([
    ...isler.bildirimler.map(async (b) => {
      const s = await gonder(b.ortam, b.token, bildirimIstegi(b, PAKET));
      if (s === "gecersiz") gecersiz.add(b.cihaz);
      if (s === "gecici" && b.kutu !== undefined) tekrar.add(b.kutu);
      if (s === "gecici" && b.tur === "hatirlat") hatirlatTekrar.push({ cihaz: b.cihaz, randevu: b.randevu });
    }),
    ...isler.canli.map(async (c) => {
      const s = await gonder(c.ortam, c.token, canliIstegi(c, PAKET, Date.now()));
      if (s === "tamam") return;
      if (c.eylem === "start") (s === "gecersiz" ? baslatGecersiz : baslatHata).push(c.cihaz);
      else if (s === "gecici") canliTekrar.push({ cihaz: c.cihaz, token: c.token });
      else if (c.eylem === "update" && s === "gecersiz") canliKapali.push(c.cihaz);
    }),
  ]);

  await rpc("mobil_isler_bitir", {
    p: {
      tamam: isler.kutu.filter((k) => !tekrar.has(k)),
      gecersiz: [...gecersiz],
      canli_kapali: canliKapali,
      baslat_hata: baslatHata,
      baslat_gecersiz: baslatGecersiz,
      canli_tekrar: canliTekrar,
      hatirlat_tekrar: hatirlatTekrar,
    },
  });
  return Response.json({ bildirim: isler.bildirimler.length, canli: isler.canli.length });
});
