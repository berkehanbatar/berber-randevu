// Saat dilimine duyarlı tarih yardımcıları. Saf fonksiyonlar (test edilebilir).

// Verilen anın, salonun saat diliminde hangi güne düştüğü: "YYYY-MM-DD"
export function gunAnahtari(an: Date, tz: string): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: tz,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(an);
}

// "YYYY-MM-DD" + n gün
export function gunEkle(gun: string, n: number): string {
  const [y, a, g] = gun.split("-").map(Number);
  return new Date(Date.UTC(y, a - 1, g + n)).toISOString().slice(0, 10);
}

// Bugünden başlayıp ufuk sonuna kadar (dahil) günler.
export function gunListesi(simdi: Date, tz: string, ufukGun: number): string[] {
  const bugun = gunAnahtari(simdi, tz);
  return Array.from({ length: ufukGun + 1 }, (_, i) => gunEkle(bugun, i));
}

// "YYYY-MM-DD" -> { gun: "Pzt", tarih: "30 Kas" }
export function gunEtiketi(gun: string): { gun: string; tarih: string } {
  const [y, a, g] = gun.split("-").map(Number);
  const d = new Date(Date.UTC(y, a - 1, g, 12));
  const f = (o: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat("tr-TR", { timeZone: "UTC", ...o }).format(d);
  return { gun: f({ weekday: "short" }), tarih: f({ day: "numeric", month: "short" }) };
}

// ISO an -> "10:30" (salon saatine göre)
export function saatEtiketi(iso: string, tz: string): string {
  return new Intl.DateTimeFormat("tr-TR", {
    timeZone: tz,
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(iso));
}

// ISO an -> "30 Kasım 2026 Pazartesi 10:30"
export function tamTarih(iso: string, tz: string): string {
  return new Intl.DateTimeFormat("tr-TR", {
    timeZone: tz,
    day: "numeric",
    month: "long",
    year: "numeric",
    weekday: "long",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(iso));
}

export function fiyatEtiketi(fiyat: number): string {
  return new Intl.NumberFormat("tr-TR", {
    style: "currency",
    currency: "TRY",
    maximumFractionDigits: 0,
  }).format(fiyat);
}

// Veritabanındaki _normalize_tr_phone ile aynı kural: geçerliyse "+905321234567", değilse null
export function telefonuNormalle(girdi: string): string | null {
  let d = girdi.replace(/\D/g, "");
  if (d.length === 12 && d.startsWith("90")) d = d.slice(2);
  else if (d.length === 11 && d.startsWith("0")) d = d.slice(1);
  return /^[2-5][0-9]{9}$/.test(d) ? "+90" + d : null;
}

// Görüntü için: "+905321234567" → "0532 123 45 67". Tanınmayan biçim olduğu gibi döner.
export function telefonGoster(tel: string): string {
  const n = telefonuNormalle(tel);
  if (!n) return tel;
  const d = n.slice(3);
  return `0${d.slice(0, 3)} ${d.slice(3, 6)} ${d.slice(6, 8)} ${d.slice(8)}`;
}

// Bir anda saat diliminin UTC'ye farkı (ms): İstanbul için +3 saat.
function dilimFarki(anMs: number, tz: string): number {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", {
      timeZone: tz,
      hourCycle: "h23",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    })
      .formatToParts(new Date(anMs))
      .map((x) => [x.type, x.value]),
  );
  const yerel = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second);
  return yerel - Math.floor(anMs / 1000) * 1000;
}

// Salonun yerel gününün başladığı an (ISO, UTC): "2026-11-30" -> "2026-11-29T21:00:00.000Z"
export function gunBaslangici(gun: string, tz: string): string {
  const [y, a, g] = gun.split("-").map(Number);
  const tahmin = Date.UTC(y, a - 1, g);
  let an = tahmin - dilimFarki(tahmin, tz);
  an = tahmin - dilimFarki(an, tz); // yaz saati geçişinde düzelt
  return new Date(an).toISOString();
}

// ISO haftanın pazartesisi: "2026-12-03" (Perşembe) -> "2026-11-30"
export function haftaBasi(gun: string): string {
  return gunEkle(gun, 1 - isoGun(gun));
}

// Ayın ilk günü: "2026-12-17" -> "2026-12-01"
export function ayBasi(gun: string): string {
  return gun.slice(0, 8) + "01";
}

// Önceki ayın ilk günü: "2026-01-17" -> "2025-12-01"
export function oncekiAyBasi(gun: string): string {
  const [y, a] = gun.split("-").map(Number);
  return new Date(Date.UTC(y, a - 2, 1)).toISOString().slice(0, 10);
}

// ISO haftanın günü: Pazartesi 1 ... Pazar 7 (working_hours.weekday ile aynı)
export function isoGun(gun: string): number {
  const [y, a, g] = gun.split("-").map(Number);
  return new Date(Date.UTC(y, a - 1, g)).getUTCDay() || 7;
}

export function gecerliGun(s: unknown): s is string {
  if (typeof s !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const [y, a, g] = s.split("-").map(Number);
  const d = new Date(Date.UTC(y, a - 1, g));
  return d.getUTCFullYear() === y && d.getUTCMonth() === a - 1 && d.getUTCDate() === g;
}

// Postgres tstzrange metni -> [başlangıç ms, bitiş ms). Örn. ["2026-11-30 21:00:00+00","2026-12-02 21:00:00+00")
export function araligiCoz(metin: string): [number, number] | null {
  const m = /^[[(]"?([^",]+)"?,"?([^",]+)"?[\])]$/.exec(metin.trim());
  if (!m) return null;
  const an = (s: string) => Date.parse(s.replace(" ", "T").replace(/([+-]\d{2})$/, "$1:00"));
  const [a, b] = [an(m[1]), an(m[2])];
  return Number.isNaN(a) || Number.isNaN(b) ? null : [a, b];
}

// Sunucu bileşenlerinde "şimdi" (render saf kalsın diye ayrı fonksiyon).
export function simdiMs(): number {
  return Date.now();
}
