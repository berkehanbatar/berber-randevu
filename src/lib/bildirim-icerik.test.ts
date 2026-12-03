import { describe, expect, it } from "vitest";
import { bildirimIcerigi, kisaTarih } from "@/lib/bildirim-icerik";

const a = {
  endpoint: "https://x",
  p256dh: "p",
  auth: "a",
  starts_at: "2026-12-05T11:30:00Z",
  timezone: "Europe/Istanbul",
  barber_name: "Ali",
  service_name: "Saç kesimi",
};

describe("bildirim içeriği", () => {
  it("salon saatiyle kısa tarih", () => {
    expect(kisaTarih(a.starts_at, a.timezone)).toBe("Cmt 5 Ara 14:30");
  });
  it("yeni randevu: başlık ve gövde, müşteri bilgisi yok", () => {
    const b = bildirimIcerigi("yeni", a);
    expect(b.title).toBe("Yeni randevu");
    expect(b.body).toBe("Cmt 5 Ara 14:30 · Saç kesimi · Ali");
    expect(b.url).toBe("/panel?g=2026-12-05");
  });
  it("hizmet adı yoksa atlanır", () => {
    expect(bildirimIcerigi("iptal", { ...a, service_name: null }).body).toBe("Cmt 5 Ara 14:30 · Ali");
  });
});
