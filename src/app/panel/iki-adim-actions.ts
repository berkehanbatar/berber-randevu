"use server";

import { redirect } from "next/navigation";
import { refresh } from "next/cache";
import { yoneticiOturumu } from "@/lib/panel";
import { oturumIstemcisi } from "@/lib/supabase/oturum";
import { metin } from "@/lib/metinler";
import { type Durum, yazi } from "./eylem-ortak";

// Yönetici 2 adımlı doğrulama (migration 63). Zorunluluğu veritabanı uygular: kod uygulaması
// kuruluysa is_admin yalnız aal2 oturumda true döner. Deneme sınırı Supabase Auth'tadır.
const m = metin.yonetim.ikiAdim;
const kodAl = (fd: FormData) => yazi(fd, "kod").replace(/\s/g, "");
const KOD = /^\d{6}$/;

// Girişten sonra kod sayfası (/panel/dogrula)
export async function koduDogrula(_o: Durum, fd: FormData): Promise<Durum> {
  const db = await oturumIstemcisi();
  const { data } = await db.auth.getUser();
  if (!data.user) redirect("/panel/giris");
  const f = data.user.factors?.find((x) => x.status === "verified" && x.factor_type === "totp");
  if (!f) redirect("/panel");
  const code = kodAl(fd);
  if (!KOD.test(code)) return { ok: false, mesaj: m.kodHatali };
  const { error } = await db.auth.mfa.challengeAndVerify({ factorId: f.id, code });
  if (error) return { ok: false, mesaj: error.status === 429 ? m.cokDeneme : m.kodHatali };
  redirect((await db.rpc("is_admin")).data === true ? "/panel/yonetim" : "/panel");
}

export type Kurulum = { id: string; qr: string; anahtar: string } | { hata: string };

export async function ikiAdimBaslat(): Promise<Kurulum> {
  const { db } = await yoneticiOturumu();
  const { data } = await db.auth.getUser();
  const eskiler = data.user?.factors ?? [];
  if (eskiler.some((x) => x.status === "verified")) return { hata: metin.hata.GENEL };
  // Yarım kalmış kurulum yenisini engellemesin.
  for (const x of eskiler) await db.auth.mfa.unenroll({ factorId: x.id });
  const { data: y, error } = await db.auth.mfa.enroll({ factorType: "totp", friendlyName: "Yönetici", issuer: metin.site.ad });
  if (error) return { hata: metin.hata.GENEL };
  return { id: y.id, qr: y.totp.qr_code, anahtar: y.totp.secret };
}

export async function ikiAdimOnayla(_o: Durum, fd: FormData): Promise<Durum> {
  const { db } = await yoneticiOturumu();
  const code = kodAl(fd);
  if (!KOD.test(code)) return { ok: false, mesaj: m.kodHatali };
  const { error } = await db.auth.mfa.challengeAndVerify({ factorId: yazi(fd, "id"), code });
  if (error) return { ok: false, mesaj: error.status === 429 ? m.cokDeneme : m.kodHatali };
  refresh();
  return { ok: true, mesaj: m.acildi };
}

// Telefon değişirken: güncel kod istenir, açık kalmış oturumdan tek tıkla kapatılamaz.
export async function ikiAdimKapat(_o: Durum, fd: FormData): Promise<Durum> {
  const { db } = await yoneticiOturumu();
  const { data } = await db.auth.getUser();
  const f = data.user?.factors?.find((x) => x.status === "verified" && x.factor_type === "totp");
  const code = kodAl(fd);
  if (!f || !KOD.test(code)) return { ok: false, mesaj: m.kodHatali };
  const { error } = await db.auth.mfa.challengeAndVerify({ factorId: f.id, code });
  if (error) return { ok: false, mesaj: error.status === 429 ? m.cokDeneme : m.kodHatali };
  const { error: e } = await db.auth.mfa.unenroll({ factorId: f.id });
  if (e) return { ok: false, mesaj: metin.hata.GENEL };
  await db.auth.refreshSession();
  refresh();
  return { ok: true, mesaj: m.kapandi };
}
