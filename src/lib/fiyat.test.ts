import { describe, expect, it } from "vitest";
import { aralik, berberToplami, uygunBerberler, type Fiyat } from "./fiyat";

const F: Fiyat[] = [
  { barber_id: "a", service_id: "sac", price: 300 },
  { barber_id: "a", service_id: "sakal", price: 150 },
  { barber_id: "m", service_id: "sac", price: 250 },
];

describe("berber fiyatları", () => {
  it("seçilen hizmetlerin toplamını verir", () => {
    expect(berberToplami(F, "a", ["sac", "sakal"])).toBe(450);
  });
  it("hizmeti yapmayan berber için null", () => {
    expect(berberToplami(F, "m", ["sac", "sakal"])).toBeNull();
  });
  it("yalnız hepsini yapan berberleri listeler", () => {
    const b = [{ id: "a", name: "Ahmet" }, { id: "m", name: "Mehmet" }];
    expect(uygunBerberler(b, F, ["sac", "sakal"])).toEqual([{ id: "a", name: "Ahmet", toplam: 450 }]);
    expect(uygunBerberler(b, F, ["sac"]).map((x) => x.toplam)).toEqual([300, 250]);
  });
  it("fiyat aralığı", () => {
    expect(aralik([300, 250])).toEqual({ en: 250, enCok: 300 });
    expect(aralik([])).toBeNull();
  });
});
