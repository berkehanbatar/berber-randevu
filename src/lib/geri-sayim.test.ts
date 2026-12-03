import { describe, expect, it } from "vitest";
import { kalanSure } from "@/lib/geri-sayim";

const bas = "2026-12-05T12:00:00Z";
const once = (ms: number) => Date.parse(bas) - ms;
const DK = 60_000;

describe("kalanSure", () => {
  it("geçmiş ya da tam başlangıç: null", () => {
    expect(kalanSure(bas, Date.parse(bas))).toBeNull();
    expect(kalanSure(bas, Date.parse(bas) + DK)).toBeNull();
    expect(kalanSure("bozuk", 0)).toBeNull();
  });
  it("son dakika", () => {
    expect(kalanSure(bas, once(30_000))).toBe("Birazdan başlıyor");
  });
  it("dakika yukarı yuvarlanır", () => {
    expect(kalanSure(bas, once(14 * DK + 10_000))).toBe("15 dk kaldı");
    expect(kalanSure(bas, once(59 * DK))).toBe("59 dk kaldı");
  });
  it("saat", () => {
    expect(kalanSure(bas, once(60 * DK))).toBe("1 saat kaldı");
    expect(kalanSure(bas, once(135 * DK))).toBe("2 saat 15 dk kaldı");
  });
  it("gün", () => {
    expect(kalanSure(bas, once(24 * 60 * DK))).toBe("1 gün kaldı");
    expect(kalanSure(bas, once(51 * 60 * DK))).toBe("2 gün 3 saat kaldı");
  });
});
