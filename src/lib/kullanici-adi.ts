// Kullanıcı adıyla giriş (yönetici hesabı, Berke 2026-12-02). Supabase Auth e-posta ister:
// "@" içermeyen giriş, teslim edilemeyen iç bir alan adına çevrilir (.invalid, RFC 2606).
// Bu adrese hiç e-posta gitmez (projede e-posta servisi yok).
export const IC_ALAN = "yonetim.invalid";
export const KULLANICI_ADI = /^[a-z0-9._-]{3,32}$/;

// Giriş kutusundaki değer -> Auth e-postası. Geçersiz kullanıcı adında null.
export function girisKimligi(giris: string): string | null {
  const g = giris.trim().toLowerCase();
  if (g.includes("@")) return g;
  return KULLANICI_ADI.test(g) ? `${g}@${IC_ALAN}` : null;
}

// Ekranda gösterilecek ad: iç adres kullanıcı adına döner.
export function gorunenKimlik(eposta: string): string {
  return eposta.endsWith("@" + IC_ALAN) ? eposta.slice(0, -(IC_ALAN.length + 1)) : eposta;
}
