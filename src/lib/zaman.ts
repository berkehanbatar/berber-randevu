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

// Sunucu bileşenlerinde "şimdi" (render saf kalsın diye ayrı fonksiyon).
export function simdiMs(): number {
  return Date.now();
}
