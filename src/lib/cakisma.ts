// Birlikte seçilemeyen hizmetler. Asıl kilit veritabanında (_valid_service_ids);
// buradakiler arayüzde seçimi kilitlemek ve panelde varsayılan önermek içindir.

export type Cakisma = { service_a: string; service_b: string };

// hizmet id -> birlikte seçilemeyeceği hizmet id'leri
export function cakismaHaritasi(liste: Cakisma[]): Map<string, Set<string>> {
  const m = new Map<string, Set<string>>();
  const ekle = (a: string, b: string) => {
    if (!m.has(a)) m.set(a, new Set());
    m.get(a)!.add(b);
  };
  for (const c of liste) {
    ekle(c.service_a, c.service_b);
    ekle(c.service_b, c.service_a);
  }
  return m;
}

const kucuk = (s: string) => s.toLocaleLowerCase("tr").replace(/\s+/g, " ").trim();

// Aynı işin iki türü: birlikte alınmaz.
const ESDEGER: [string, string][] = [
  ["saç kesimi", "çocuk saç kesimi"],
  ["sakal tıraşı", "ustura tıraş"],
];

// Paket adındaki parça -> karşılık gelen tek hizmet ("Saç + sakal + yıkama").
// Yalnız bu tam parçalar tanınır: tahmin yok ("Saç + sakal" "Saç boyama"yı kilitlemesin).
const PARCA: Record<string, string> = {
  saç: "saç kesimi",
  sakal: "sakal tıraşı",
  yıkama: "saç yıkama",
};

// Hizmetin kapsadığı tek hizmetler; paket değilse ya da parçası tanınmıyorsa kendisi.
function bilesenler(ad: string): string[] {
  if (!ad.includes("+")) return [ad];
  const p = ad.split("+").map((x) => PARCA[x.trim()]);
  return p.every(Boolean) ? p : [ad];
}

function cakisir(a: string, b: string) {
  if (a === b) return false;
  const ba = bilesenler(a);
  const bb = bilesenler(b);
  return ba.some((x) =>
    bb.some((y) => x === y || ESDEGER.some(([e1, e2]) => (e1 === x && e2 === y) || (e1 === y && e2 === x))),
  );
}

// Yeni eklenen hizmet için varsayılan çakışanlar; sahip panelden değiştirebilir.
export function varsayilanCakisanlar(yeni: string, mevcut: { id: string; name: string }[]): string[] {
  const y = kucuk(yeni);
  return mevcut.filter((h) => cakisir(y, kucuk(h.name))).map((h) => h.id);
}
