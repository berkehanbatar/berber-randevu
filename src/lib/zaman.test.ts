import { describe, expect, it } from "vitest";
import {
  araligiCoz,
  gecerliGun,
  gunAnahtari,
  gunBaslangici,
  gunEkle,
  gunListesi,
  haftaBasi,
  saatEtiketi,
  telefonGoster,
  telefonuNormalle,
} from "./zaman";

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

describe("telefonGoster", () => {
  it.each([
    ["+905550000099", "0555 000 00 99"],
    ["+902121234567", "0212 123 45 67"],
    ["bilinmeyen", "bilinmeyen"],
  ])("%s -> %s", (g, b) => expect(telefonGoster(g)).toBe(b));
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

describe("panel takvim yardımcıları", () => {
  it("yerel gün başlangıcını UTC'ye çevirir", () => {
    expect(gunBaslangici("2026-11-30", TZ)).toBe("2026-11-29T21:00:00.000Z");
    expect(gunBaslangici("2026-11-30", "UTC")).toBe("2026-11-30T00:00:00.000Z");
  });
  it("yaz saati geçişinde doğru farkı kullanır", () => {
    // Berlin 29 Mart 2026'da 02:00'de ileri alınır; gün başlangıcı hâlâ +1 saat
    expect(gunBaslangici("2026-03-29", "Europe/Berlin")).toBe("2026-03-28T23:00:00.000Z");
    expect(gunBaslangici("2026-03-30", "Europe/Berlin")).toBe("2026-03-29T22:00:00.000Z");
  });
  it("haftanın pazartesisini bulur", () => {
    expect(haftaBasi("2026-12-03")).toBe("2026-11-30");
    expect(haftaBasi("2026-11-30")).toBe("2026-11-30");
    expect(haftaBasi("2026-12-06")).toBe("2026-11-30");
  });
  it("geçersiz günü reddeder", () => {
    expect(gecerliGun("2026-02-30")).toBe(false);
    expect(gecerliGun("2026-12-01")).toBe(true);
    expect(gecerliGun("abc")).toBe(false);
  });
});

describe("araligiCoz", () => {
  it("Postgres tstzrange metnini çözer", () => {
    expect(araligiCoz('["2026-11-30 21:00:00+00","2026-12-02 21:00:00+00")')).toEqual([
      Date.parse("2026-11-30T21:00:00Z"),
      Date.parse("2026-12-02T21:00:00Z"),
    ]);
    expect(araligiCoz('["2026-11-30 21:00:00+03","2026-12-02 21:00:00.5+03")')?.[0]).toBe(
      Date.parse("2026-11-30T18:00:00Z"),
    );
    expect(araligiCoz("bozuk")).toBeNull();
  });
});
