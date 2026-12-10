import { describe, expect, it } from "vitest";
import { bildirimIcerigi, kisaTarih } from "@/lib/bildirim-icerik";
import { BILDIRIM_ONAY_SURUMU } from "@/lib/metinler";

const a = {
  endpoint: "https://x",
  p256dh: "p",
  auth: "a",
  starts_at: "2026-12-05T11:30:00Z",
  timezone: "Europe/Istanbul",
  barber_name: "Ali",
  service_name: "Saç kesimi",
  customer_name: "Ayşe Yılmaz",
  consent_version: BILDIRIM_ONAY_SURUMU,
};

describe("bildirim içeriği", () => {
  it("salon saatiyle kısa tarih", () => {
    expect(kisaTarih(a.starts_at, a.timezone)).toBe("Cmt 5 Ara 14:30");
  });
  it("yeni randevu: başlık ve gövdede müşteri adı soyadı", () => {
    const b = bildirimIcerigi("yeni", a);
    expect(b.title).toBe("Yeni randevu");
    expect(b.body).toBe("Ayşe Yılmaz · Cmt 5 Ara 14:30 · Saç kesimi · Ali");
    expect(b.url).toBe("/panel?g=2026-12-05");
  });
  it("hizmet adı yoksa atlanır", () => {
    expect(bildirimIcerigi("iptal", { ...a, service_name: null }).body).toBe("Ayşe Yılmaz · Cmt 5 Ara 14:30 · Ali");
  });
  it("eski rıza sürümüne ad gitmez", () => {
    expect(bildirimIcerigi("yeni", { ...a, consent_version: "panel-bildirim-2026-12-04b" }).body).toBe(
      "Cmt 5 Ara 14:30 · Saç kesimi · Ali",
    );
    expect(bildirimIcerigi("yeni", { ...a, consent_version: undefined }).body).not.toContain("Ayşe");
  });
  it("anonimleştirilmiş/boş ad atlanır", () => {
    expect(bildirimIcerigi("yeni", { ...a, customer_name: null }).body).toBe("Cmt 5 Ara 14:30 · Saç kesimi · Ali");
    expect(bildirimIcerigi("yeni", { ...a, customer_name: "  " }).body).toBe("Cmt 5 Ara 14:30 · Saç kesimi · Ali");
  });
});
