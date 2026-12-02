import { describe, expect, it } from "vitest";
import { oturumCerezSecenegi } from "./oturum-suresi";

const kalici = { path: "/", sameSite: "lax" as const, httpOnly: false, maxAge: 400 * 86400 };

describe("oturumu açık tut", () => {
  it("işaretliyse seçenekler aynen kalır (kalıcı çerez)", () => {
    expect(oturumCerezSecenegi("jeton", kalici, false)).toEqual(kalici);
  });
  it("işaretsizse maxAge/expires kalkar (tarayıcı oturumu çerezi)", () => {
    const s = oturumCerezSecenegi("jeton", { ...kalici, expires: new Date() }, true);
    expect(s.maxAge).toBeUndefined();
    expect(s.expires).toBeUndefined();
    expect(s.path).toBe("/");
  });
  it("silme (maxAge 0 ya da boş değer) bozulmaz", () => {
    expect(oturumCerezSecenegi("", { ...kalici, maxAge: 0 }, true).maxAge).toBe(0);
    expect(oturumCerezSecenegi("x", { ...kalici, maxAge: 0 }, true).maxAge).toBe(0);
  });
});
