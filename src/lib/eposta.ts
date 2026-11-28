import "server-only";

export type Eposta = { kime: string; konu: string; govde: string };

// Şimdilik e-posta gönderilmez, sunucu konsoluna yazılır (Resend Faz 4/5'te bağlanacak).
// Kişisel veri içerdiği için yalnız `next dev` altında konsola yazılır.
export async function epostaGonder(e: Eposta): Promise<void> {
  if (process.env.NODE_ENV !== "development") {
    console.warn("[eposta] gönderici yapılandırılmadı, e-posta atlandı");
    return;
  }
  console.log(`\n[eposta] Kime: ${e.kime}\nKonu: ${e.konu}\n\n${e.govde}\n`);
}
