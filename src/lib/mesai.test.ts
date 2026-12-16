import { describe, expect, it } from "vitest";
import { kapsaniyor, LISTE_SINIRI, mesaiDisindakiler, randevuSatirlari, saatSorunlari } from "./mesai";

const TZ = "Europe/Istanbul"; // UTC+3, yaz saati yok
const r = (bas: string, bit: string, ek: Partial<{ customer_name: string | null; customer_phone: string | null; barbers: { name: string } | null }> = {}) => ({
  starts_at: bas,
  ends_at: bit,
  customer_name: "Ali Veli",
  customer_phone: "+905321234567",
  ...ek,
});

describe("kapsaniyor", () => {
  it("tek aralığın içi", () => {
    expect(kapsaniyor([{ start_time: "09:00:00", end_time: "12:00:00" }], 600, 630)).toBe(true);
    expect(kapsaniyor([{ start_time: "09:00:00", end_time: "12:00:00" }], 690, 720)).toBe(true);
    expect(kapsaniyor([{ start_time: "09:00:00", end_time: "12:00:00" }], 720, 750)).toBe(false);
  });
  it("arka arkaya aralıkların birleşimi (sırasız gelse de)", () => {
    const a = [
      { start_time: "12:00", end_time: "14:00" },
      { start_time: "09:00", end_time: "12:00" },
    ];
    expect(kapsaniyor(a, 705, 735)).toBe(true);
  });
  it("arada boşluk varsa dışarıda", () => {
    const a = [
      { start_time: "09:00", end_time: "10:00" },
      { start_time: "10:30", end_time: "12:00" },
    ];
    expect(kapsaniyor(a, 590, 640)).toBe(false);
    expect(kapsaniyor(a, 600, 630)).toBe(false);
  });
  it("gece yarısı bitişi 24:00 = 1440", () => {
    expect(kapsaniyor([{ start_time: "23:00:00", end_time: "24:00:00" }], 1410, 1440)).toBe(true);
  });
  it("aralık yoksa dışarıda", () => {
    expect(kapsaniyor([], 600, 630)).toBe(false);
  });
});

describe("mesaiDisindakiler", () => {
  // 2026-12-21 Pazartesi
  const haftalik = [{ weekday: 1, start_time: "09:00:00", end_time: "12:00:00" }];
  it("haftalık aralığın içindeki randevu uyarı vermez", () => {
    const x = r("2026-12-21T07:00:00Z", "2026-12-21T07:30:00Z"); // 10:00 yerel
    expect(mesaiDisindakiler([x], TZ, haftalik, [])).toEqual([]);
  });
  it("haftalık dışı, güne özel ek saat varsa içeride", () => {
    const x = r("2026-12-21T10:00:00Z", "2026-12-21T10:30:00Z"); // 13:00 yerel
    expect(mesaiDisindakiler([x], TZ, haftalik, [])).toEqual([x]);
    expect(mesaiDisindakiler([x], TZ, haftalik, [{ day: "2026-12-21", start_time: "12:00:00", end_time: "14:00:00" }])).toEqual([]);
    // başka günün ek saati sayılmaz
    expect(mesaiDisindakiler([x], TZ, haftalik, [{ day: "2026-12-28", start_time: "12:00:00", end_time: "14:00:00" }])).toEqual([x]);
  });
  it("kapalı gün dışarıda", () => {
    const x = r("2026-12-22T07:00:00Z", "2026-12-22T07:30:00Z"); // Salı 10:00
    expect(mesaiDisindakiler([x], TZ, haftalik, [])).toEqual([x]);
  });
  it("gün ve dakika salon saatiyle hesaplanır (UTC değil)", () => {
    // 2026-12-21T22:00Z = Salı 01:00 yerel; UTC'ye göre Pazartesi olurdu
    const x = r("2026-12-21T22:00:00Z", "2026-12-21T22:30:00Z");
    expect(mesaiDisindakiler([x], TZ, [{ weekday: 1, start_time: "00:00:00", end_time: "24:00:00" }], [])).toEqual([x]);
    expect(mesaiDisindakiler([x], TZ, [{ weekday: 2, start_time: "01:00:00", end_time: "02:00:00" }], [])).toEqual([]);
  });
  it("gece yarısında biten randevu 24:00 bitişli aralıkta içeride", () => {
    const x = r("2026-12-21T20:30:00Z", "2026-12-21T21:00:00Z"); // 23:30–00:00 yerel
    expect(mesaiDisindakiler([x], TZ, [{ weekday: 1, start_time: "23:00:00", end_time: "24:00:00" }], [])).toEqual([]);
  });
});

describe("randevuSatirlari", () => {
  it("tarih, saat, ad ve telefon salon saatiyle yazılır", () => {
    expect(randevuSatirlari([r("2026-12-21T07:00:00Z", "2026-12-21T07:30:00Z")], TZ)).toEqual([
      "Pzt 21 Ara 10:00 · Ali Veli · 0532 123 45 67",
    ]);
  });
  it("istenirse kuaför adı; telefon yoksa yazılmaz, ad yoksa tire", () => {
    const x = r("2026-12-21T07:00:00Z", "2026-12-21T07:30:00Z", { customer_name: null, customer_phone: null, barbers: { name: "Mehmet" } });
    expect(randevuSatirlari([x], TZ, true)).toEqual(["Pzt 21 Ara 10:00 · Mehmet · —"]);
    expect(randevuSatirlari([x], TZ)).toEqual(["Pzt 21 Ara 10:00 · —"]);
  });
  it("sınırdan fazlası tek satırda sayılır", () => {
    const liste = Array.from({ length: LISTE_SINIRI + 5 }, () => r("2026-12-21T07:00:00Z", "2026-12-21T07:30:00Z"));
    const s = randevuSatirlari(liste, TZ);
    expect(s).toHaveLength(LISTE_SINIRI + 1);
    expect(s.at(-1)).toBe("… ve 5 randevu daha");
  });
});

describe("saatSorunlari", () => {
  const gun = [{ start_time: "09:00", end_time: "12:00" }, { start_time: "13:15", end_time: "18:00" }];
  const d = (bas: number, sure = 30, ek: Partial<{ izinli: boolean; adim: number; araliklar: typeof gun }> = {}) =>
    saatSorunlari({ araliklar: gun, bas, bit: bas + sure, adim: 30, izinli: false, ...ek });

  it("mesai içi ve ızgarada: sorun yok", () => {
    expect(d(9 * 60)).toEqual([]);
    expect(d(11 * 60 + 30)).toEqual([]);
    expect(d(13 * 60 + 45)).toEqual([]); // ızgara aralığın başından sayılır (13:15 + 30)
  });
  it("mesai dışı: başta, sonda taşan, öğle arası, çalışılmayan gün", () => {
    expect(d(8 * 60 + 30)).toEqual(["mesai"]);
    expect(d(11 * 60 + 45)).toEqual(["mesai"]);
    expect(d(12 * 60)).toEqual(["mesai"]);
    expect(d(10 * 60, 30, { araliklar: [] })).toEqual(["mesai"]);
  });
  it("ızgara dışı", () => {
    expect(d(9 * 60 + 10)).toEqual(["izgara"]);
    expect(d(14 * 60)).toEqual(["izgara"]); // 13:15 aralığında 14:00 ızgarada değil
  });
  it("izin, diğerleriyle birlikte de", () => {
    expect(d(9 * 60, 30, { izinli: true })).toEqual(["izin"]);
    expect(d(8 * 60, 30, { izinli: true })).toEqual(["mesai", "izin"]);
  });
});
