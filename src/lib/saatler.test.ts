import { describe, expect, it } from "vitest";
import { araliklariBaloncuga, baloncukSaati, baloncuklariAraliga } from "./saatler";

describe("saat baloncukları", () => {
  it("baloncuk saatini verir", () => {
    expect(baloncukSaati(0)).toBe("00:00");
    expect(baloncukSaati(19)).toBe("09:30");
    expect(baloncukSaati(48)).toBe("24:00");
  });
  it("yan yana baloncukları tek aralığa birleştirir", () => {
    expect(baloncuklariAraliga([20, 18, 19, 24])).toEqual([
      { start: "09:00", end: "10:30" },
      { start: "12:00", end: "12:30" },
    ]);
  });
  it("gece yarısına kadar uzanan aralık 24:00'te biter", () => {
    expect(baloncuklariAraliga([46, 47])).toEqual([{ start: "23:00", end: "24:00" }]);
    expect(baloncuklariAraliga([0])).toEqual([{ start: "00:00", end: "00:30" }]);
  });
  it("boş ve geçersiz girdiyi ayıklar", () => {
    expect(baloncuklariAraliga([])).toEqual([]);
    expect(baloncuklariAraliga([-1, 48, 1.5, 3, 3])).toEqual([{ start: "01:30", end: "02:00" }]);
  });
  it("kayıtlı aralıkları baloncuğa çevirir (gidiş-dönüş)", () => {
    const b = araliklariBaloncuga([
      { start_time: "09:00:00", end_time: "13:00:00" },
      { start_time: "14:00:00", end_time: "19:00:00" },
    ]);
    expect(b.length).toBe(8 + 10);
    expect(baloncuklariAraliga(b)).toEqual([
      { start: "09:00", end: "13:00" },
      { start: "14:00", end: "19:00" },
    ]);
    expect(araliklariBaloncuga([{ start_time: "23:30:00", end_time: "24:00:00" }])).toEqual([47]);
  });
  it("yarım saate oturmayan eski aralıkta yalnız tam kalan baloncukları alır", () => {
    expect(araliklariBaloncuga([{ start_time: "09:15:00", end_time: "10:30:00" }])).toEqual([19, 20]);
  });
});
