import { describe, expect, it } from "vitest";
import { gunHucreleri } from "./takvim";

// 2026-12-14 Pazartesi, İstanbul (UTC+3): 14:00 yerel = 11:00Z.
const temel = {
  gun: "2026-12-14",
  tz: "Europe/Istanbul",
  simdi: Date.parse("2026-12-14T11:10:00Z"),
  saatler: [{ weekday: 1, start_time: "14:00", end_time: "15:00" }],
  izinler: [],
};

describe("gunHucreleri", () => {
  it("gelmedi işaretli randevu saati boşaltır; yerine yazılan kapıdan gelen görünür", () => {
    const h = gunHucreleri({
      ...temel,
      randevular: [
        { id: "gelmedi", starts_at: "2026-12-14T11:00:00Z", ends_at: "2026-12-14T11:30:00Z", status: "no_show", customer_name: "A" },
        { id: "kapidan", starts_at: "2026-12-14T11:05:00Z", ends_at: "2026-12-14T11:35:00Z", status: "completed", customer_name: null },
      ],
    });
    expect(h[0]).toMatchObject({ dk: 840, durum: "dolu", randevuId: "kapidan" });
    expect(h[1]).toMatchObject({ dk: 870, durum: "dolu", randevuId: "kapidan" });
  });

  it("iptal saati boş bırakır; tek başına gelmedi kaydı görünür kalır", () => {
    const h = gunHucreleri({
      ...temel,
      randevular: [
        { id: "i", starts_at: "2026-12-14T11:00:00Z", ends_at: "2026-12-14T11:30:00Z", status: "cancelled", customer_name: "A" },
        { id: "g", starts_at: "2026-12-14T11:30:00Z", ends_at: "2026-12-14T12:00:00Z", status: "no_show", customer_name: "B" },
      ],
    });
    expect(h[0]).toMatchObject({ durum: "bos" });
    expect(h[1]).toMatchObject({ durum: "dolu", randevuId: "g" });
  });
});
