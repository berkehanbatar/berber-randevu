import { describe, expect, it } from "vitest";
import { girisKimligi, gorunenKimlik } from "./kullanici-adi";

describe("kullanıcı adıyla giriş", () => {
  it("e-posta olduğu gibi (küçük harf) kalır", () => {
    expect(girisKimligi(" Demo-Sahip@Berber.test ")).toBe("demo-sahip@berber.test");
  });
  it("kullanıcı adı iç adrese çevrilir", () => {
    expect(girisKimligi("Yonetici")).toBe("yonetici@yonetim.invalid");
  });
  it("geçersiz kullanıcı adı reddedilir", () => {
    expect(girisKimligi("ab")).toBeNull();
    expect(girisKimligi("ad soyad")).toBeNull();
    expect(girisKimligi("çağrı")).toBeNull();
  });
  it("iç adres ekranda kullanıcı adı görünür", () => {
    expect(gorunenKimlik("yonetici@yonetim.invalid")).toBe("yonetici");
    expect(gorunenKimlik("a@b.test")).toBe("a@b.test");
  });
});
