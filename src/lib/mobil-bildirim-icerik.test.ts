import { describe, expect, it } from "vitest";
import { bildirimIstegi, canliIstegi, yanitSinifi, type Bildirim, type CanliDurum } from "../../supabase/functions/mobil-bildirim/icerik";

const b: Bildirim = {
  kutu: 1, cihaz: "c", token: "t", ortam: "production", tur: "yeni", randevu: "r1",
  bas: "2026-12-23T11:30:00Z", tz: "Europe/Istanbul", kuafor: "Ali", hizmet: "Saç kesimi",
};
const durum: CanliDurum = {
  faz: "bekliyor", id: "r1", bas: 1_800_000_000_000, bit: 1_800_001_800_000, hizmet: "Saç kesimi", kuafor: "Ali", sonraki: null, kalan: 0,
};

describe("APNs bildirimi", () => {
  it("yeni randevu: salon saatiyle yazılır", () => {
    const i = bildirimIstegi(b, "p.k") as { govde: { aps: { alert: { title: string; body: string } } }; basliklar: Record<string, string> };
    expect(i.govde.aps.alert).toEqual({ title: "Yeni randevu", body: "Çar 23 Ara 14:30 · Saç kesimi · Ali" });
    expect(i.basliklar["apns-topic"]).toBe("p.k");
  });
  it("hatırlatma: kalan dakika başlıkta, randevu başlayınca süresi dolar", () => {
    const i = bildirimIstegi({ ...b, tur: "hatirlat", dakika: 15 }, "p.k") as { govde: { aps: { alert: { title: string; body: string } } }; basliklar: Record<string, string> };
    expect(i.govde.aps.alert).toEqual({ title: "15 dakika kaldı", body: "14:30 · Saç kesimi · Ali" });
    expect(Number(i.basliklar["apns-expiration"])).toBe(Date.parse(b.bas) / 1000);
  });
});

describe("Canlı Etkinlik", () => {
  const simdi = durum.bas - 3_600_000;
  const aps = (e: "start" | "update" | "end", d = durum) =>
    (canliIstegi({ cihaz: "c", ortam: "production", eylem: e, token: "t", durum: d }, "p.k", simdi).govde as { aps: Record<string, unknown> }).aps;
  it("başlatma expo-widgets sözleşmesine uyar", () => {
    const a = aps("start");
    expect(a["attributes-type"]).toBe("LiveActivityAttributes");
    const cs = a["content-state"] as { name: string; props: string };
    expect(cs.name).toBe("RandevuSayaci");
    expect(JSON.parse(cs.props)).toEqual(durum);
    expect((a.alert as { body: string }).body).toBe("60 dakika sonra · Saç kesimi · Ali");
  });
  it("güncelleme uyarı sesi çıkarmaz, bitiş hemen kalkar", () => {
    expect(aps("update").alert).toBeUndefined();
    expect(aps("end")["dismissal-date"]).toBe(simdi / 1000);
  });
  it("eskime zamanı faza göre", () => {
    expect(aps("update")["stale-date"]).toBe(durum.bas / 1000 + 120);
    expect(aps("update", { ...durum, faz: "koltukta" })["stale-date"]).toBe(durum.bit / 1000 + 120);
  });
});

it("APNs yanıt sınıfları", () => {
  expect(yanitSinifi(200, undefined)).toBe("tamam");
  expect(yanitSinifi(410, "Unregistered")).toBe("gecersiz");
  expect(yanitSinifi(400, "BadDeviceToken")).toBe("gecersiz");
  expect(yanitSinifi(503, undefined)).toBe("gecici");
  expect(yanitSinifi(403, "InvalidProviderToken")).toBe("kalici");
});
