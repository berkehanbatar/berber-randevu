import { describe, expect, it } from "vitest";
import type { Randevu } from "../veri/tipler";
import { fiyatCoz, gecmisSaatler, hazirHizmetler, ortakFiyat, turTahmini } from "./hizmet";

describe("hizmet", () => {
  it("türü addan bulur", () => {
    expect(["Saç kesimi", "SAKAL TIRAŞI", "Saç + sakal", "Cilt bakımı", "Ağda", "Çocuk tıraşı", "Kına"].map(turTahmini)).toEqual([1, 2, 6, 3, 4, 1, 5]);
    expect(turTahmini("s")).toBeNull();
  });
  it("var olan hazır hizmeti önermez", () => {
    expect(hazirHizmetler(["SAÇ KESİMİ"])).not.toContain("Saç kesimi");
    expect(hazirHizmetler([])).toContain("Saç kesimi");
  });
  it("fiyatı çözer", () => {
    expect([fiyatCoz("500"), fiyatCoz("499,90"), fiyatCoz(" "), fiyatCoz("5o0"), fiyatCoz("-5")]).toEqual([500, 499.9, null, undefined, undefined]);
  });
  it("ortak fiyat: aynı, farklı, eksik", () => {
    const f = [{ barber_id: "a", service_id: "h", price: 500 }, { barber_id: "b", service_id: "h", price: 600 }];
    expect(ortakFiyat(f, "h", ["a"])).toEqual({ deger: "500", ipucu: "" });
    expect(ortakFiyat(f, "h", ["a", "b"])).toEqual({ deger: "", ipucu: "500–600" });
    expect(ortakFiyat(f, "h", ["a", "c"])).toEqual({ deger: "", ipucu: "500" });
    expect(ortakFiyat(f, "x", ["a"])).toEqual({ deger: "", ipucu: "Fiyat yaz" });
  });
  it("geçmiş saatler: çeyreklere iner, çakışanı işaretler, gece yarısını geçer", () => {
    const saat = (iso: string) => new Intl.DateTimeFormat("tr-TR", { timeZone: "Europe/Istanbul", hour: "2-digit", minute: "2-digit" }).format(new Date(iso));
    const simdi = Date.parse("2026-12-23T21:20:00Z"); // 00:20
    const r = { barber_id: "a", status: "confirmed", starts_at: "2026-12-23T20:00:00Z", ends_at: "2026-12-23T20:30:00Z" } as Randevu; // 23:00-23:30
    const l = gecmisSaatler(simdi, saat, [r], "a", 8);
    expect(l.map((x) => x.saat)).toEqual(["00:15", "00:00", "23:45", "23:30", "23:15", "23:00", "22:45", "22:30"]);
    expect(l.map((x) => x.dolu)).toEqual([false, false, false, false, true, true, true, false]);
  });
});
