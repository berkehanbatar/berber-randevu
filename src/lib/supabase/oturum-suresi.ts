// "Oturumu açık tut" (giriş formu). İşaretliyse Supabase çerezleri 7 gün yaşar (@supabase/ssr
// varsayılanı 400 gün; panelde kişisel veri ve yönetici yetkisi olduğu için kısaltıldı).
// Süre kayar: erişim jetonu 1 saatte bir yenilenir, proxy her yenilemede çerezi yeniden
// 7 günle yazar; yani panele 7 gün hiç girilmezse çıkış yapılır (OWASP oturum yönetimi).
// İşaretsizse çerezler tarayıcı oturumu çerezine çevrilir: tarayıcı kapanınca giriş biter.
// Tercih bu zorunlu çerezde durur; proxy her yenilemede ona bakar.
import type { CookieOptions } from "@supabase/ssr";

export const KISA_OTURUM_CEREZI = "oturum_kisa";
export const OTURUM_GUN = 7;

// Tarayıcıda Supabase istemcisi yok (yalnız sunucu okur): oturum jetonu betiğe kapalı (httpOnly),
// yalnız HTTPS'te gider (secure; yerel http geliştirmede kapalı), başka siteden gelen POST'ta gitmez (lax).
const SERTLESTIR: CookieOptions = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax",
  path: "/",
};

export function oturumCerezSecenegi(value: string, options: CookieOptions | undefined, kisa: boolean): CookieOptions {
  const o = { ...options, ...SERTLESTIR };
  // Silme (boş değer / maxAge 0) olduğu gibi kalır, yoksa çıkışta çerez silinmez.
  if (value === "" || o.maxAge === 0) return o;
  if (!kisa) return { ...o, maxAge: OTURUM_GUN * 86400, expires: undefined };
  const geri = { ...o };
  delete geri.maxAge;
  delete geri.expires;
  return geri;
}
