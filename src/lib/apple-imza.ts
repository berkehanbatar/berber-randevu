import { X509Certificate } from "node:crypto";

// App Store'un imzaladığı veriyi (JWS) doğrular: işlem makbuzu ve sunucu bildirimi. Zincir, buraya
// gömülü Apple Root CA - G3'e kadar denetlenir; makbuzun kendi getirdiği köke güvenilmez.
// Kaynak: https://www.apple.com/certificateauthority/AppleRootCA-G3.cer
// SHA-256: 63343ABFB89A6A03EBB57E9B3F5FA7BE7C4F5C756F3017B3A8C488C3653E9179
const APPLE_KOK =
  "MIICQzCCAcmgAwIBAgIILcX8iNLFS5UwCgYIKoZIzj0EAwMwZzEbMBkGA1UEAwwSQXBwbGUgUm9vdCBDQSAtIEczMSYwJAYDVQQLDB1BcHBsZSBDZXJ0aWZpY2F0aW9uIEF1dGhvcml0eTETMBEGA1UECgwKQXBwbGUgSW5jLjELMAkGA1UEBhMCVVMwHhcNMTQwNDMwMTgxOTA2WhcNMzkwNDMwMTgxOTA2WjBnMRswGQYDVQQDDBJBcHBsZSBSb290IENBIC0gRzMxJjAkBgNVBAsMHUFwcGxlIENlcnRpZmljYXRpb24gQXV0aG9yaXR5MRMwEQYDVQQKDApBcHBsZSBJbmMuMQswCQYDVQQGEwJVUzB2MBAGByqGSM49AgEGBSuBBAAiA2IABJjpLz1AcqTtkyJygRMc3RCV8cWjTnHcFBbZDuWmBSp3ZHtfTjjTuxxEtX/1H7YyYl3J6YRbTzBPEVoA/VhYDKX1DyxNB0cTddqXl5dvMVztK517IDvYuVTZXpmkOlEKMaNCMEAwHQYDVR0OBBYEFLuw3qFYM4iapIqZ3r6966/ayySrMA8GA1UdEwEB/wQFMAMBAf8wDgYDVR0PAQH/BAQDAgEGMAoGCCqGSM49BAMDA2gAMGUCMQCD6cHEFl4aXTQY2e3v9GwOAEZLuN+yRhHFD/3meoyhpmvOwgPUnPWTxnS4at+qIxUCMG1mihDK1A3UT82NQz60imOlM27jbdoXt2QfyFMm+YhidDkLF1vLUagM6BgD56KyKA==";

// Apple'ın bu iş için verdiği sertifikaların işaret uzantıları (DER): App Store imzası ve ara kurum.
// Bunlar olmadan Apple'ın başka amaçla (ör. geliştiriciye) verdiği sertifika da geçerdi.
const YAPRAK_OID = Buffer.from("060a2a864886f7636406" + "0b01", "hex"); // 1.2.840.113635.100.6.11.1
const ARA_OID = Buffer.from("060a2a864886f7636406" + "0201", "hex"); // 1.2.840.113635.100.6.2.1

export class ImzaHatasi extends Error {}
const olmali = (kosul: unknown, neden: string) => {
  if (!kosul) throw new ImzaHatasi(neden);
};
const cozJson = (b64: string): Record<string, unknown> => {
  const j: unknown = JSON.parse(Buffer.from(b64, "base64url").toString("utf8"));
  olmali(j && typeof j === "object" && !Array.isArray(j), "json");
  return j as Record<string, unknown>;
};

export async function appleCoz(jws: unknown, kokB64 = APPLE_KOK): Promise<Record<string, unknown>> {
  olmali(typeof jws === "string" && jws.length < 60_000, "biçim");
  const parca = (jws as string).split(".");
  olmali(parca.length === 3 && parca.every((p) => /^[\w-]+$/.test(p)), "biçim");
  try {
    const baslik = cozJson(parca[0]);
    const x5c = baslik.x5c;
    olmali(baslik.alg === "ES256" && Array.isArray(x5c) && x5c.length === 3 && x5c.every((s) => typeof s === "string"), "başlık");
    const [yaprak, ara] = (x5c as string[]).slice(0, 2).map((s) => new X509Certificate(Buffer.from(s, "base64")));
    const kok = new X509Certificate(Buffer.from(kokB64, "base64"));
    olmali(ara.checkIssued(kok) && ara.verify(kok.publicKey), "ara sertifika");
    olmali(yaprak.checkIssued(ara) && yaprak.verify(ara.publicKey), "yaprak sertifika");
    olmali(ara.ca && !yaprak.ca, "sertifika türü");
    olmali(yaprak.raw.includes(YAPRAK_OID) && ara.raw.includes(ARA_OID), "sertifika amacı");

    const anahtar = await crypto.subtle.importKey(
      "spki", new Uint8Array(yaprak.publicKey.export({ type: "spki", format: "der" })), { name: "ECDSA", namedCurve: "P-256" }, false, ["verify"],
    );
    const imzali = new TextEncoder().encode(`${parca[0]}.${parca[1]}`);
    olmali(await crypto.subtle.verify({ name: "ECDSA", hash: "SHA-256" }, anahtar, new Uint8Array(Buffer.from(parca[2], "base64url")), imzali), "imza");

    const govde = cozJson(parca[1]);
    // Geçerlilik imza anına göre: Apple sertifikası sonradan dolsa da eski makbuz geçerlidir.
    const an = Number(govde.signedDate);
    olmali(Number.isFinite(an) && an < Date.now() + 5 * 60_000, "imza zamanı");
    for (const s of [yaprak, ara, kok]) olmali(Date.parse(s.validFrom) <= an && an <= Date.parse(s.validTo), "sertifika süresi");
    return govde;
  } catch (e) {
    if (e instanceof ImzaHatasi) throw e;
    throw new ImzaHatasi("çözülemedi");
  }
}
