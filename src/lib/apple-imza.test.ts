import { describe, expect, it } from "vitest";
import { appleCoz } from "./apple-imza";
import { slugYap } from "./slug";
import ornek from "./apple-imza.ornek.json";

const parcala = (j: string) => j.split(".");
const b64 = (o: unknown) => Buffer.from(JSON.stringify(o)).toString("base64url");

describe("Apple imzası", () => {
  it("zinciri ve imzası doğru makbuzu çözer", async () => {
    expect((await appleCoz(ornek.gecerli, ornek.kok)).transactionId).toBe("1");
  });
  it("Apple köküne bağlanmayan makbuzu reddeder", async () => {
    await expect(appleCoz(ornek.gecerli)).rejects.toThrow("ara sertifika");
  });
  it("değiştirilmiş içeriği reddeder", async () => {
    const [a, , c] = parcala(ornek.gecerli);
    await expect(appleCoz(`${a}.${b64({ transactionId: "2", signedDate: Date.now() })}.${c}`, ornek.kok)).rejects.toThrow("imza");
  });
  it("App Store amacı taşımayan sertifikayı reddeder", async () => {
    await expect(appleCoz(ornek.amacsiz, ornek.kok)).rejects.toThrow("sertifika amacı");
  });
  it("sertifika süresi dışındaki ve gelecekteki imzayı reddeder", async () => {
    await expect(appleCoz(ornek.eskiTarihli, ornek.kok)).rejects.toThrow("sertifika süresi");
    await expect(appleCoz(ornek.gelecek, ornek.kok)).rejects.toThrow("imza zamanı");
  });
  it("imzasız algoritmayı, eksik zinciri ve bozuk girdiyi reddeder", async () => {
    const [a, b, c] = parcala(ornek.gecerli);
    const baslik = JSON.parse(Buffer.from(a, "base64url").toString()) as { x5c: string[] };
    for (const j of [
      `${b64({ ...baslik, alg: "none" })}.${b}.${c}`, `${b64({ alg: "ES256", x5c: baslik.x5c.slice(0, 1) })}.${b}.${c}`,
      `${b64({ alg: "ES256", x5c: ["AA", "AA", "AA"] })}.${b}.${c}`, "a.b", "", null, 5, {}, "a.b.c",
    ]) await expect(appleCoz(j, ornek.kok)).rejects.toThrow();
  });
});

describe("slugYap", () => {
  it("Türkçe adı adrese çevirir", () => {
    expect(slugYap("Usta'nın Yeri – Kuaför & Berber")).toBe("ustanin-yeri-kuafor-berber");
    expect(slugYap("İSTANBUL ÇİĞDEM Şükrü Öz")).toBe("istanbul-cigdem-sukru-oz");
    expect(slugYap("!!")).toBe("kuafor-salonu");
    expect(slugYap("a".repeat(54) + " bb")).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
  });
});
