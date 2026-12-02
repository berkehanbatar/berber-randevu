// "Oturumu açık tut" (giriş formu). İşaretliyse Supabase çerezleri kalıcıdır (@supabase/ssr
// varsayılanı 400 gün; oturum proxy'de yenilenir). İşaretsizse çerezler tarayıcı oturumu
// çerezine çevrilir: tarayıcı kapanınca giriş biter (ortak bilgisayar).
// Tercih bu zorunlu çerezde durur; proxy her yenilemede ona bakar.
import type { CookieOptions } from "@supabase/ssr";

export const KISA_OTURUM_CEREZI = "oturum_kisa";

export function oturumCerezSecenegi(value: string, options: CookieOptions | undefined, kisa: boolean): CookieOptions {
  const o = options ?? {};
  // Silme (boş değer / maxAge 0) olduğu gibi kalır, yoksa çıkışta çerez silinmez.
  if (!kisa || value === "" || o.maxAge === 0) return o;
  const geri = { ...o };
  delete geri.maxAge;
  delete geri.expires;
  return geri;
}
