// Müşterinin randevu bağlantıları yalnız kendi tarayıcısında (localStorage) tutulur; çerez değil,
// sunucuya gönderilmez. Aynı cihazdan siteye girince "Randevun" kutusunda görünür.
export type KayitliRandevu = {
  jeton: string;
  salon: string;
  salonSlug: string;
  baslangic: string; // ISO
  tz: string;
  puanSon?: string; // puan penceresinin bitişi (ISO); geçmiş randevu o zamana kadar cihazda kalır
};

const ANAHTAR = "randevularim";
const OLAY = "randevularim-degisti";
const EN_COK = 5;

function oku(): KayitliRandevu[] {
  try {
    const v = JSON.parse(localStorage.getItem(ANAHTAR) ?? "[]");
    return Array.isArray(v) ? v.filter((r) => r && typeof r.jeton === "string") : [];
  } catch {
    return [];
  }
}

function yaz(liste: KayitliRandevu[]) {
  try {
    if (liste.length) localStorage.setItem(ANAHTAR, JSON.stringify(liste));
    else localStorage.removeItem(ANAHTAR);
  } catch {
    // gizli sekme / depolama kapalı: sessizce geç
  }
  onbellek = null;
  window.dispatchEvent(new Event(OLAY));
}

// Geçmiş randevular listede tutulmaz; yalnız puan penceresi (puanSon) hâlâ açık olanlar kalır.
function gelecek(liste: KayitliRandevu[], simdi = Date.now()) {
  return liste.filter((r) => Date.parse(r.baslangic) > simdi || (!!r.puanSon && Date.parse(r.puanSon) > simdi));
}

export function randevuKaydet(r: KayitliRandevu) {
  const liste = gelecek(oku()).filter((x) => x.jeton !== r.jeton);
  liste.push(r);
  liste.sort((a, b) => Date.parse(a.baslangic) - Date.parse(b.baslangic));
  yaz(liste.slice(0, EN_COK));
}

// Sunucudan gelen güncel hâl: geçersizler silinir, saati değişenler güncellenir.
export function randevulariEsitle(guncel: ({ jeton: string; gecersiz: true } | ({ gecersiz?: false } & KayitliRandevu))[]) {
  const harita = new Map(guncel.map((g) => [g.jeton, g]));
  const liste = oku().flatMap((r) => {
    const g = harita.get(r.jeton);
    if (!g) return [r];
    if (g.gecersiz) return [];
    const y: KayitliRandevu = { jeton: g.jeton, salon: g.salon, salonSlug: g.salonSlug, baslangic: g.baslangic, tz: g.tz };
    if (g.puanSon) y.puanSon = g.puanSon;
    return [y];
  });
  liste.sort((a, b) => Date.parse(a.baslangic) - Date.parse(b.baslangic));
  if (JSON.stringify(liste) !== JSON.stringify(oku())) yaz(liste);
}

export function randevuUnut(jeton: string) {
  const liste = oku();
  if (liste.some((x) => x.jeton === jeton)) yaz(liste.filter((x) => x.jeton !== jeton));
}

// useSyncExternalStore için: aynı içerikte aynı dizi döner.
let onbellek: { ham: string | null; liste: KayitliRandevu[] } | null = null;
export function randevulariAl(): KayitliRandevu[] {
  let ham: string | null = null;
  try {
    ham = localStorage.getItem(ANAHTAR);
  } catch {}
  if (!onbellek || onbellek.ham !== ham) onbellek = { ham, liste: gelecek(oku()) };
  return onbellek.liste;
}

export function randevulariDinle(f: () => void) {
  window.addEventListener(OLAY, f);
  window.addEventListener("storage", f);
  return () => {
    window.removeEventListener(OLAY, f);
    window.removeEventListener("storage", f);
  };
}
