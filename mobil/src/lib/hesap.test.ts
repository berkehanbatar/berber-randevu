import { describe, expect, it } from "vitest";
import { canliDurum, gunSaatleri, isaretlenebilir, izindenCikar, kalanSure, musteriAra, musteriler, rapor, sayac, siradaki } from "./hesap";
import { bosSaatMetni, gecikmeMetni, hatirlatmaMetni, whatsappAdresi } from "./mesaj";
import type { Randevu } from "../veri/tipler";

const TZ = "Europe/Istanbul";
const simdi = Date.parse("2026-12-23T09:00:00Z"); // 12:00 İstanbul, Çarşamba
let n = 0;
const r = (dk: number, ek: Partial<Randevu> = {}): Randevu => ({
  id: `r${++n}`, barber_id: "a", status: "confirmed", source: "online", price: 500, customer_name: "Ali Veli", customer_phone: "+905321234567",
  created_at: "2026-12-01T00:00:00Z", hizmetler: ["Saç kesimi"],
  starts_at: new Date(simdi + dk * 60_000).toISOString(), ends_at: new Date(simdi + (dk + 30) * 60_000).toISOString(), ...ek,
});
const gun = 1440;

describe("sıradaki randevu", () => {
  it("iptal ve gelmedi atlanır; süren ayrı", () => {
    const l = [r(90), r(20, { status: "cancelled" }), r(-10), r(-5, { status: "no_show" }), r(40)];
    const s = siradaki(l, simdi);
    expect(s.siradaki).toBe(l[4]);
    expect(s.koltukta).toEqual([l[2]]);
  });
});

describe("canlı durum", () => {
  const d = (l: Randevu[], kapsam = ["a"], once = 60) => canliDurum(l, simdi, TZ, once, () => "Ali", kapsam);
  it("pencere dışında etkinlik yok", () => expect(d([r(61)])).toBeNull());
  it("tek kuaförde süren randevu, sonraki ve kalan", () => {
    const l = [r(-10), r(30), r(90), r(gun)];
    expect(d(l)).toMatchObject({ faz: "koltukta", id: l[0].id, sonraki: Date.parse(l[1].starts_at), kalan: 2 });
  });
  it("birden çok kuaförde yalnız sıradaki", () => {
    const l = [r(-10), r(30, { barber_id: "b" })];
    expect(d(l, ["a", "b"])).toMatchObject({ faz: "bekliyor", id: l[1].id, sonraki: null, kalan: 0 });
  });
  it("içerikte müşteri bilgisi yok", () => expect(JSON.stringify(d([r(10)]))).not.toMatch(/Veli|532/));
});

it("süre biçimleri", () => {
  expect([0, 59_000, 65 * 60_000, 120 * 60_000, 25 * 3_600_000].map(kalanSure)).toEqual(["şimdi", "1 dk", "1 sa 05 dk", "2 sa", "1 gün 1 sa"]);
  expect([-5, 725_000, 3_665_000].map(sayac)).toEqual(["00:00", "12:05", "1:01:05"]);
});

describe("müşteriler", () => {
  const gelis = (g: number) => r(-g * gun, { status: "completed" });
  it("gruplar, toplar, uzaklaşanı bulur", () => {
    const [m] = musteriler([gelis(60), gelis(80), gelis(100), r(-40 * gun, { status: "no_show" })], simdi);
    expect(m).toMatchObject({ gelen: 3, gelmeyen: 1, toplam: 1500, ortalamaGun: 20, uzaklasti: true });
  });
  it("ileri randevusu olan uzaklaşmış sayılmaz; telefonsuz kayıt girmez", () => {
    const l = musteriler([gelis(60), gelis(80), gelis(100), r(gun), r(5, { customer_phone: null })], simdi);
    expect(l).toHaveLength(1);
    expect(l[0].uzaklasti).toBe(false);
  });
  it("Türkçe harf ve son haneyle arama", () => {
    const l = musteriler([r(1, { customer_name: "İsmail Işık" })], simdi);
    for (const q of ["ism", "ışık", "4567", "0532"]) expect(musteriAra(l, q)).toHaveLength(1);
    expect(musteriAra(l, "9999")).toHaveLength(0);
  });
});

it("rapor: yalnız gelenler kazanç, oranlar", () => {
  const x = rapor(
    [r(-60, { status: "completed" }), r(-120, { status: "completed", source: "walk_in", barber_id: "b", price: 300 }), r(-180, { status: "no_show" }), r(-90), r(-gun, { status: "completed" })],
    "2026-12-23", "2026-12-24", TZ, simdi,
  );
  expect(x).toMatchObject({ kazanc: 800, kesim: 2, gelmedi: 1, isaretsiz: 1, internetOrani: 1 });
  expect(x.gelmemeOrani).toBeCloseTo(1 / 3);
  expect(x.kuaforler[0]).toEqual({ id: "a", kesim: 1, kazanc: 500 });
  expect(x.haftaGunu[2]).toBe(2);
  expect(x.saatler).toEqual([{ saat: 10, adet: 1 }, { saat: 11, adet: 1 }]);
});

it("işaretleme penceresi DB kuralıyla aynı", () => {
  expect(isaretlenebilir(r(-10), simdi)).toEqual({ geldi: false, gelmedi: true });
  expect(isaretlenebilir(r(-40), simdi)).toEqual({ geldi: true, gelmedi: true });
  expect(isaretlenebilir(r(-8 * gun), simdi)).toEqual({ geldi: false, gelmedi: false });
});

it("mesajlar", () => {
  expect(hatirlatmaMetni("Ali Veli", r(120).starts_at, TZ, "Salon", simdi)).toContain("Merhaba Ali, Salon randevunu hatırlatmak istedik: bugün saat 14:00.");
  expect(hatirlatmaMetni(null, r(gun).starts_at, TZ, "Salon", simdi)).toContain("yarın saat 12:00");
  expect(gecikmeMetni("Ali", r(60).starts_at, TZ, "Salon", 15)).toContain("13:00 randevun yaklaşık 15 dakika");
  expect(bosSaatMetni("Salon", [{ gun: "2026-12-23", dakikalar: [600, 630] }, { gun: "2026-12-24", dakikalar: [] }], "l")).toBe("Salon boş saatler\n23 Ara Çar: 10:00, 10:30\nRandevu: l");
  expect(whatsappAdresi("0532 123 45 67", "a b")).toBe("https://wa.me/905321234567?text=a%20b");
  expect(whatsappAdresi("0216 123 45 67", "a")).toBeNull();
});

describe("saat ızgarası", () => {
  // Çarşamba 11:00–14:00 çalışma, şimdi 12:00
  const g = (randevular: Randevu[], izinler: [number, number][] = [], weekday = 3) =>
    gunSaatleri({ gun: "2026-12-23", tz: TZ, simdi, saatler: [{ weekday, start_time: "11:00:00", end_time: "14:00:00" }], ekler: [], izinler, randevular }).map((h) => `${h.dk / 60}${h.durum}${h.r ? "*" : ""}`);
  it("geçmiş gri, süren ve gelecek dolu, boş, kapalı", () => {
    const l = [r(-60, { status: "completed" }), r(0), r(60)];
    expect(g(l, [[simdi + 90 * 60_000, simdi + 120 * 60_000]])).toEqual(["11gecmis*", "11.5gecmis", "12dolu*", "12.5bos", "13dolu*", "13.5kapali"]);
  });
  it("iptal görünmez, gelmeyenin yerine yazılan görünür", () => {
    const yeni = r(0, { source: "walk_in", status: "completed" });
    expect(gunSaatleri({ gun: "2026-12-23", tz: TZ, simdi, saatler: [{ weekday: 3, start_time: "12:00", end_time: "13:00" }], ekler: [], izinler: [], randevular: [r(0, { status: "no_show" }), yeni, r(30, { status: "cancelled" })] }).map((h) => h.r?.id)).toEqual([yeni.id, undefined]);
  });
  it("izinli saatteki ve mesai dışındaki randevu kaybolmaz", () => {
    expect(g([r(60), r(300)], [[simdi, simdi + gun * 60_000]]).filter((x) => x.includes("*"))).toEqual(["13dolu*", "17dolu*"]);
    expect(g([], [], 5)).toEqual([]);
  });
  it("yarım saatten taşan kayıt iki kutuda, ikincisi devam", () => {
    const h = gunSaatleri({ gun: "2026-12-23", tz: TZ, simdi, saatler: [{ weekday: 3, start_time: "12:00", end_time: "13:00" }], ekler: [], izinler: [], randevular: [r(7)] });
    expect(h.map((x) => x.devam)).toEqual([false, true]);
  });
  it("kapalı aralıktan saat açma kalan parçaları korur", () => {
    expect(izindenCikar([0, 90], [30, 60])).toEqual([[0, 30], [60, 90]]);
    expect(izindenCikar([30, 60], [30, 60])).toEqual([]);
    expect(izindenCikar([30, 90], [30, 60])).toEqual([[60, 90]]);
  });
});
