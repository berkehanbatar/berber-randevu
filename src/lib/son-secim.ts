// "Aynı randevuyu tekrar al": salon başına son seçilen berber ve hizmetler yalnız bu tarayıcıda
// (localStorage) tutulur; sunucuya gönderilmez. Ad ve telefon SAKLANMAZ.
import { cakismaHaritasi, type Cakisma } from "@/lib/cakisma";
import { EN_COK_HIZMET, type Fiyat } from "@/lib/fiyat";

export type SonSecim = { berber: string; hizmetler: string[] };
type Kayitlar = Record<string, SonSecim & { zaman: number }>;

const ANAHTAR = "son-secimler";
const OLAY = "son-secimler-degisti";
const EN_COK_SALON = 10;
const OMUR_MS = 180 * 24 * 60 * 60 * 1000; // aydınlatma metni: "en çok 180 gün"

function okuHam(): string {
  try {
    return localStorage.getItem(ANAHTAR) ?? "";
  } catch {
    return "";
  }
}

function coz(ham: string): Kayitlar {
  try {
    const v = JSON.parse(ham || "{}");
    return v && typeof v === "object" && !Array.isArray(v) ? v : {};
  } catch {
    return {};
  }
}

function yaz(k: Kayitlar) {
  try {
    if (Object.keys(k).length) localStorage.setItem(ANAHTAR, JSON.stringify(k));
    else localStorage.removeItem(ANAHTAR);
  } catch {
    // gizli sekme / depolama kapalı: sessizce geç
  }
  window.dispatchEvent(new Event(OLAY));
}

export function sonSecimKaydet(salonSlug: string, s: SonSecim) {
  const k = coz(okuHam());
  k[salonSlug] = { berber: s.berber, hizmetler: s.hizmetler.slice(0, EN_COK_HIZMET), zaman: Date.now() };
  // En eski salonlar düşer.
  const sirali = Object.entries(k)
    .filter(([, v]) => Date.now() - v.zaman < OMUR_MS) // süresi dolanlar silinir
    .sort((a, b) => b[1].zaman - a[1].zaman)
    .slice(0, EN_COK_SALON);
  yaz(Object.fromEntries(sirali));
}

export function sonSecimSil(salonSlug: string) {
  const k = coz(okuHam());
  if (!(salonSlug in k)) return;
  delete k[salonSlug];
  yaz(k);
}

// useSyncExternalStore için: anlık görüntü ham metin (değer olarak karşılaştırılır).
export const sonSecimHam = okuHam;
export function sonSecimDinle(f: () => void) {
  window.addEventListener(OLAY, f);
  window.addEventListener("storage", f);
  return () => {
    window.removeEventListener(OLAY, f);
    window.removeEventListener("storage", f);
  };
}

export function sonSecimAl(ham: string, salonSlug: string): SonSecim | null {
  const s = coz(ham)[salonSlug];
  if (!s || typeof s.berber !== "string" || !Array.isArray(s.hizmetler)) return null;
  if (!(Date.now() - s.zaman < OMUR_MS)) return null; // süresi dolan kayıt gösterilmez
  return { berber: s.berber, hizmetler: s.hizmetler.filter((x) => typeof x === "string") };
}

// Seçim bugün hâlâ alınabilir mi: berber bu hizmetlerin hepsini yapıyor, hizmetler aktif ve
// birbiriyle çakışmıyor. Değilse null (eski seçim gösterilmez).
export function gecerliSecim(
  s: SonSecim | null,
  veri: { hizmetIdleri: string[]; berberIdleri: string[]; fiyatlar: Fiyat[]; cakismalar: Cakisma[] },
): SonSecim | null {
  if (!s || !s.hizmetler.length || s.hizmetler.length > EN_COK_HIZMET) return null;
  if (!veri.berberIdleri.includes(s.berber)) return null;
  const harita = cakismaHaritasi(veri.cakismalar);
  for (const h of s.hizmetler) {
    if (!veri.hizmetIdleri.includes(h)) return null;
    if (!veri.fiyatlar.some((f) => f.barber_id === s.berber && f.service_id === h)) return null;
    if (s.hizmetler.some((x) => x !== h && harita.get(h)?.has(x))) return null;
  }
  return s;
}
