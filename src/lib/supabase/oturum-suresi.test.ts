import { describe, expect, it } from "vitest";
import { oturumCerezSecenegi } from "./oturum-suresi";

const kalici = { path: "/", sameSite: "lax" as const, httpOnly: false, maxAge: 400 * 86400 };

describe("oturumu açık tut", () => {
  it("işaretliyse çerez 7 gün yaşar (400 gün değil)", () => {
    const s = oturumCerezSecenegi("jeton", { ...kalici, expires: new Date() }, false);
    expect(s.maxAge).toBe(7 * 86400);
    expect(s.expires).toBeUndefined();
    expect(s.path).toBe("/");
  });
  it("işaretsizse maxAge/expires kalkar (tarayıcı oturumu çerezi)", () => {
    const s = oturumCerezSecenegi("jeton", { ...kalici, expires: new Date() }, true);
    expect(s.maxAge).toBeUndefined();
    expect(s.expires).toBeUndefined();
    expect(s.path).toBe("/");
  });
  it("oturum çerezi betiğe kapalı ve başka siteye gitmez (httpOnly, lax)", () => {
    for (const kisa of [true, false]) {
      const s = oturumCerezSecenegi("jeton", { ...kalici, sameSite: "none" }, kisa);
      expect(s.httpOnly).toBe(true);
      expect(s.sameSite).toBe("lax");
    }
    expect(oturumCerezSecenegi("", { ...kalici, maxAge: 0 }, false).httpOnly).toBe(true);
  });
  it("silme (maxAge 0 ya da boş değer) bozulmaz", () => {
    expect(oturumCerezSecenegi("", { ...kalici, maxAge: 0 }, true).maxAge).toBe(0);
    expect(oturumCerezSecenegi("x", { ...kalici, maxAge: 0 }, true).maxAge).toBe(0);
    expect(oturumCerezSecenegi("", { ...kalici, maxAge: 0 }, false).maxAge).toBe(0);
  });
});
