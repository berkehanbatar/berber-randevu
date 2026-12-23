import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { anonIstemci, yetkiliIstemci } from "@/lib/supabase/sunucu";
import { hataMetni, metin } from "@/lib/metinler";

// iPhone uygulamasının (mobil/) sunucuya ihtiyaç duyduğu birkaç işlem. Uygulama verinin tamamını
// kendi oturumuyla doğrudan Supabase'den okur/yazar (RLS); buraya yalnız service role gerektiren
// işler gelir: deneme sayaçlı giriş, şifre değiştirme, kuaför hesabı açma/kapatma.
// Yetki çerezle değil Authorization: Bearer ile: başka sitenin sayfası bu istekleri yapamaz (CSRF yok).

export const yanit = (govde: unknown, status = 200) =>
  Response.json(govde, { status, headers: { "Cache-Control": "no-store" } });
export const hataYaniti = (kod: string, status = 400) => yanit({ hata: hataMetni(kod) }, status);

export async function govdeOku(req: Request, enCok = 10_000): Promise<Record<string, unknown>> {
  if (Number(req.headers.get("content-length") ?? 0) > enCok) return {};
  const j: unknown = await req.json().catch(() => null);
  return j && typeof j === "object" && !Array.isArray(j) ? (j as Record<string, unknown>) : {};
}
export const metinAl = (g: Record<string, unknown>, ad: string, enCok: number) => {
  const v = g[ad];
  return typeof v === "string" ? v.slice(0, enCok) : "";
};

export async function mobilOturum(req: Request) {
  const jeton = /^Bearer ([\w.-]{20,4096})$/.exec(req.headers.get("authorization") ?? "")?.[1];
  if (!jeton) return null;
  const { data } = await anonIstemci().auth.getUser(jeton);
  if (!data.user) return null;
  const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${jeton}` } },
  });
  return { db, jeton, kullanici: data.user };
}

// Oturumdaki kişinin açık salonu (sahip, kuaför ya da kayıtlı yönetici erişimi)
export async function mobilSalon(req: Request) {
  const o = await mobilOturum(req);
  if (!o || o.kullanici.app_metadata?.sifre_degismeli === true) return null;
  const { data } = await o.db.rpc("panel_me");
  const s = ((data ?? []) as { id: string; active: boolean; role: string; admin_until: string | null }[])[0];
  return s?.active ? { ...o, salonId: s.id, rol: s.role, yonetici: s.admin_until !== null } : null;
}

// Salonu sahip yetkisiyle yöneten: sahibin kendisi ya da o salona girmiş yönetici (migration 60).
export async function mobilSahip(req: Request) {
  const o = await mobilSalon(req);
  return o && o.rol === "owner" ? o : null;
}
// Service role ile yapılan hesap işlemi veritabanı izine düşmez: yönetici yapıyorsa işlemden ÖNCE
// kendi oturumuyla kaydedilir. false = kayıt yazılamadı, işlem yapılmamalı.
export async function yoneticiIzi(o: { db: SupabaseClient; yonetici: boolean }, kuaforId: string, islem: "insert" | "delete") {
  if (!o.yonetici) return true;
  const { error } = await o.db.rpc("admin_hesap_izi", { p_barber_id: kuaforId, p_islem: islem });
  return !error;
}

// Şifre denemesi: web paneliyle AYNI kural (panel/actions.ts girisYap): deneme önce sayılır
// (e-posta + IP kilidi, migration 50), Turnstile jetonunu Supabase Auth doğrular.
export async function sifreDene(req: Request, eposta: string, sifre: string, captchaToken: string) {
  const m = metin.panel.giris;
  if (!captchaToken) return { hata: m.dogrulama } as const;
  const admin = yetkiliIstemci();
  const ip = req.headers.get("cf-connecting-ip")?.slice(0, 64) ?? "";
  const { data: kalan, error: e1 } = await admin.rpc("login_begin", { p_email: eposta, p_ip: ip });
  if (e1) return { hata: metin.hata.GENEL } as const;
  if ((kalan as number) > 0) return { hata: m.kilitli(Math.ceil((kalan as number) / 60)) } as const;
  const gecici = anonIstemci();
  const { data, error } = await gecici.auth.signInWithPassword({ email: eposta, password: sifre, options: { captchaToken } });
  const sonuc = !error ? "ok" : error.code === "invalid_credentials" ? "fail" : "void";
  if (sonuc !== "fail") {
    const { error: e2 } = await admin.rpc("login_finish", { p_email: eposta, p_ip: ip, p_result: sonuc });
    if (e2) console.error("[mobil-giris] deneme sayacı yazılamadı", e2.code);
  }
  if (error?.code === "captcha_failed") return { hata: m.dogrulama } as const;
  if (error || !data.session) return { hata: sonuc === "fail" ? m.hatali : metin.hata.GENEL, yanlis: sonuc === "fail" } as const;
  return { oturum: data.session, istemci: gecici } as const;
}
