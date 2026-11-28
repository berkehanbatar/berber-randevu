import { describe, expect, it } from "vitest";
import { gunAnahtari, gunEkle, gunListesi, saatEtiketi, telefonuNormalle } from "./zaman";

const TZ = "Europe/Istanbul";

describe("zaman", () => {
  it("UTC gece yarısına yakın anı İstanbul gününe çevirir", () => {
    // 22:30 UTC = ertesi gün 01:30 İstanbul
    expect(gunAnahtari(new Date("2026-11-29T22:30:00Z"), TZ)).toBe("2026-11-30");
  });
  it("ay/yıl sınırında gün ekler", () => {
    expect(gunEkle("2026-12-31", 1)).toBe("2027-01-01");
    expect(gunEkle("2028-02-28", 1)).toBe("2028-02-29");
  });
  it("ufuk dahil gün listesi üretir", () => {
    const l = gunListesi(new Date("2026-11-29T10:00:00Z"), TZ, 2);
    expect(l).toEqual(["2026-11-29", "2026-11-30", "2026-12-01"]);
  });
  it("saati salon diliminde gösterir", () => {
    expect(saatEtiketi("2026-11-30T07:30:00Z", TZ)).toBe("10:30");
  });
});

describe("telefonuNormalle", () => {
  it.each([
    ["0532 123 45 67", "+905321234567"],
    ["+90 532 123 45 67", "+905321234567"],
    ["5321234567", "+905321234567"],
    ["(0212) 123-4567", "+902121234567"],
  ])("%s -> %s", (g, b) => expect(telefonuNormalle(g)).toBe(b));
  it.each(["", "123", "0632 123 45 67", "05321234567 8"])("geçersiz: %s", (g) =>
    expect(telefonuNormalle(g)).toBeNull(),
  );
});
