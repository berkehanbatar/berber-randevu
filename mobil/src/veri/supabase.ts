import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import * as Crypto from "expo-crypto";
import { AppState } from "react-native";
import { guvenliDepo } from "@/lib/guvenli-depo";
import {
  AYDINLATMA_SURUMU, FOTO_ONAY_SURUMU, SALON_FOTO_ONAY_SURUMU, SOZLU_ONAY_SURUMU, MOBIL_RIZA_SURUMU, hataMetni, varsayilanCakisanlar, BALONCUK_DK, metin,
} from "@/site";
import type { Kaynak } from "./kaynak";
import { PanelHatasi, type Ben, type Dosya, type Kuafor, type Randevu, type SilinecekRandevu, type YonetimSalonu, type ErisimKaydi, type Odeme } from "./tipler";

export const SITE = process.env.EXPO_PUBLIC_SITE ?? "https://kuaforrandevun.com";

type DbHata = { code?: string; message?: string } | null;
// Web panelindeki dbHatasi ile aynı eşleme.
function firlat(e: DbHata): never {
  const kod =
    e?.code === "23P01" ? "OVERLAP"
    : ["23514", "22007", "22P02", "23503"].includes(e?.code ?? "") ? "INVALID_INPUT"
    : e?.code === "42501" ? "NOT_OWNER"
    : e?.code === "P0001" && /^[A-Z_]+$/.test(e.message ?? "") ? e.message!
    : /network|fetch|timeout|abort/i.test(e?.message ?? "") ? "BAGLANTI"
    : "GENEL";
  throw new PanelHatasi(kod, kod === "BAGLANTI" ? "İnternet bağlantısı yok ya da çok yavaş. Bağlanınca tekrar dene." : hataMetni(kod));
}
const denetle = <T,>(r: { data: T; error: DbHata }): NonNullable<T> => {
  if (r.error) firlat(r.error);
  return r.data as NonNullable<T>;
};
// RLS başka salonun satırını sessizce atlar: hiç satır değişmediyse yetki yoktur.
const degisti = (r: { data: unknown[] | null; error: DbHata }) => {
  if (!denetle(r).length) throw new PanelHatasi("NOT_OWNER", hataMetni("NOT_OWNER"));
};

const RANDEVU_ALANLARI =
  "id, barber_id, starts_at, ends_at, status, source, price, customer_name, customer_phone, created_at, appointment_services(name)";
const SALON_ALANLARI =
  "name, phone, address, city, maps_url, notice, about, slot_step_minutes, booking_horizon_days, min_notice_minutes, cancel_cutoff_minutes, logo_path, cover_path";

export function supabaseKaynagi(): Kaynak {
  const url = process.env.EXPO_PUBLIC_SUPABASE_URL ?? "https://ayarsiz.invalid";
  const db: SupabaseClient = createClient(url, process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? "ayarsiz", {
    auth: { storage: guvenliDepo, persistSession: true, autoRefreshToken: true, detectSessionInUrl: false },
    global: {
      fetch: (i, o) => {
        const c = new AbortController();
        const t = setTimeout(() => c.abort(), 20_000);
        return fetch(i, { ...o, signal: c.signal }).finally(() => clearTimeout(t));
      },
    },
  });
  AppState.addEventListener("change", (d) => (d === "active" ? db.auth.startAutoRefresh() : db.auth.stopAutoRefresh()));

  // Service role gerektiren birkaç iş web sunucusundan geçer (src/app/api/mobil).
  async function sunucu(yontem: string, yol: string, govde?: unknown, oturumlu = true): Promise<Record<string, unknown>> {
    const basliklar: Record<string, string> = { "content-type": "application/json" };
    if (oturumlu) basliklar.authorization = `Bearer ${(await db.auth.getSession()).data.session?.access_token ?? ""}`;
    let r: Response;
    try {
      r = await fetch(`${SITE}/api/mobil/${yol}`, { method: yontem, headers: basliklar, body: govde ? JSON.stringify(govde) : undefined });
    } catch {
      firlat({ message: "network" });
    }
    const j = (await r.json().catch(() => ({}))) as Record<string, unknown>;
    if (!r.ok) throw new PanelHatasi("SUNUCU", typeof j.hata === "string" ? j.hata : hataMetni("GENEL"));
    return j;
  }
  // Salon sayfasının önbelleği; başarısız olursa birkaç dakikada kendiliğinden yenilenir.
  const vitriniYenile = () => void sunucu("POST", "yenile").catch(() => {});

  const uzanti = (d: Dosya) => {
    const b = new Uint8Array(d.baytlar);
    if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "jpg";
    throw new PanelHatasi("PHOTO_INVALID", hataMetni("PHOTO_INVALID"));
  };
  const rastgele = () => Array.from(Crypto.getRandomBytes(16), (x) => x.toString(16).padStart(2, "0")).join("");
  async function yukle(kova: string, yol: string, d: Dosya, sinir: number, onbellek: string) {
    if (!d.baytlar.byteLength || d.baytlar.byteLength > sinir) throw new PanelHatasi("PHOTO_INVALID", hataMetni("PHOTO_INVALID"));
    const { error } = await db.storage.from(kova).upload(yol, d.baytlar, { contentType: "image/jpeg", cacheControl: onbellek, upsert: false });
    if (error) firlat(error);
  }
  const kullanici = async () => (await db.auth.getSession()).data.session?.user.id ?? "";

  const k: Kaynak = {
    demo: false,
    yonetim: {
      async salonlar() { return denetle(await db.rpc("admin_salon_listesi")) as YonetimSalonu[]; },
      async gir(salonId) { denetle(await db.rpc("admin_access_start", { p_salon_id: salonId })); },
      async bitir() {
        const r = await db.rpc("admin_access_end");
        if (r.error) firlat(r.error);
      },
      async kayitlar() { return denetle(await db.rpc("admin_erisim_kayitlari")) as ErisimKaydi[]; },
      async odemeler(salonId) { return denetle(await db.rpc("admin_payments", { p_salon_id: salonId })) as Odeme[]; },
      async odemeKaydet(salonId, ay, tutar, not) {
        const bitis = denetle(await db.rpc("admin_record_payment", { p_salon_id: salonId, p_months: ay, p_amount: tutar, p_note: not })) as string;
        vitriniYenile();
        return bitis;
      },
      async yayinKarar(salonId, onay) {
        const r = await db.rpc("admin_yayin_karar", { p_salon_id: salonId, p_onay: onay });
        if (r.error) firlat(r.error);
        vitriniYenile();
      },
    },

    async ben(): Promise<Ben | null> {
      const { data: s } = await db.auth.getSession();
      if (!s.session) return null;
      const { data: u, error } = await db.auth.getUser();
      if (error || !u.user) {
        // Oturum sunucuda kapatılmışsa giriş ekranı; bağlantı yoksa hata (oturum silinmez).
        if (error?.status === 401 || error?.status === 403) {
          await db.auth.signOut({ scope: "local" });
          return null;
        }
        firlat({ message: "network" });
      }
      const [panel, yon] = await Promise.all([db.rpc("panel_me"), db.rpc("is_admin")]);
      const yonetici = denetle(yon) === true;
      const kodGerekli = u.user.factors?.some((f) => f.status === "verified") === true
        && (await db.auth.mfa.getAuthenticatorAssuranceLevel()).data?.currentLevel !== "aal2";
      const satir = (denetle(panel) as {
        id: string; slug: string; name: string; timezone: string; active: boolean; role: string; barber_id: string | null; setup: boolean; admin_until: string | null;
      }[])[0];
      const taban = {
        kullaniciId: u.user.id, eposta: u.user.email ?? "", rol: satir?.role === "barber" ? ("kuafor" as const) : ("sahip" as const),
        kuaforId: satir?.barber_id ?? null, sifreDegismeli: u.user.app_metadata?.sifre_degismeli === true,
        kodGerekli, yonetici, yoneticiErisimi: !!satir?.admin_until, uyelikBitis: null, silinmeTarihi: null, salon: null,
      };
      if (!satir) return { ...taban, durum: "salon-yok" };
      const salon = { id: satir.id, slug: satir.slug, name: satir.name, timezone: satir.timezone, setup: satir.setup === true };
      // panel_membership yöneticinin kendi salonunu döndürür: başkasının salonundayken okunmaz.
      const sahip = satir.role === "owner" && !satir.admin_until;
      const [uye, sil] = await Promise.all([
        sahip ? db.rpc("panel_membership") : null,
        sahip && !satir.active ? db.rpc("panel_deletion") : null,
      ]);
      const uyelik = (uye?.data as { paid_until: string; lapsed: boolean }[] | null)?.[0];
      const silinme = (sil?.data as string | null) ?? null;
      return {
        ...taban, salon, uyelikBitis: uyelik?.paid_until ?? null, silinmeTarihi: silinme,
        durum: satir.active ? "acik" : silinme ? "silinecek" : uyelik?.lapsed ? "suresi-doldu" : "pasif",
      };
    },
    async giris(eposta, sifre, turnstile) {
      const j = await sunucu("POST", "giris", { eposta, sifre, turnstile }, false);
      const { error } = await db.auth.setSession({ access_token: String(j.access_token), refresh_token: String(j.refresh_token) });
      if (error) firlat(error);
    },
    async kodDogrula(code) {
      const { data, error } = await db.auth.getUser();
      if (error) firlat({ message: "network" });
      const f = data.user.factors?.find((x) => x.status === "verified" && x.factor_type === "totp");
      if (!f) return;
      const r = await db.auth.mfa.challengeAndVerify({ factorId: f.id, code });
      if (!r.error) return;
      if (!r.error.status) firlat({ message: "network" });
      const m = metin.yonetim.ikiAdim;
      throw new PanelHatasi("KOD", r.error.status === 429 ? m.cokDeneme : m.kodHatali);
    },
    async kayit(b, turnstile) {
      const j = await sunucu("POST", "kayit", { ...b, turnstile }, false);
      if (typeof j.access_token !== "string") return false;
      const { error } = await db.auth.setSession({ access_token: j.access_token, refresh_token: String(j.refresh_token) });
      return !error;
    },
    async cikis() {
      await db.auth.signOut({ scope: "local" });
    },
    async sifreDegistir(mevcut, yeni, turnstile) {
      await sunucu("POST", "sifre", { mevcut, yeni, turnstile });
      await db.auth.refreshSession();
    },
    async hesabimiSil() {
      await sunucu("DELETE", "hesap");
      await db.auth.signOut({ scope: "local" });
    },

    async randevular(salonId, bas, son) {
      // PostgREST tek yanıtta en çok 1000 satır verir.
      const hepsi: Randevu[] = [];
      for (let i = 0; ; i += 1000) {
        const l = denetle(
          await db.from("appointments").select(RANDEVU_ALANLARI).eq("salon_id", salonId).gte("starts_at", bas).lt("starts_at", son)
            .order("starts_at").order("id").range(i, i + 999),
        ) as unknown as (Omit<Randevu, "hizmetler"> & { appointment_services: { name: string }[] | null })[];
        for (const { appointment_services, ...r } of l) {
          hepsi.push({ ...r, price: r.price === null ? null : Number(r.price), hizmetler: (appointment_services ?? []).map((x) => x.name).sort() });
        }
        if (l.length < 1000) return hepsi;
      }
    },
    async randevuEkle(r) {
      const d = denetle(
        await db.rpc("panel_add_appointment", {
          p_service_ids: r.hizmetler, p_barber_id: r.kuafor, p_date: r.gun, p_time: r.saat, p_customer_name: r.ad.trim(),
          p_customer_phone: r.telefon.trim(), p_consent_version: SOZLU_ONAY_SURUMU, p_notice_version: AYDINLATMA_SURUMU,
        }),
      ) as { appointment_id: string }[];
      return d[0]?.appointment_id ?? "";
    },
    async kapidanGeldi(hizmetler, kuafor, saat) {
      denetle(await db.rpc("panel_walk_in", { p_service_ids: hizmetler, p_barber_id: kuafor, ...(saat ? { p_time: saat } : {}) }));
    },
    async randevuTasi(id, kuafor, gun, saat) {
      denetle(await db.rpc("panel_reschedule_appointment", { p_appointment_id: id, p_barber_id: kuafor, p_date: gun, p_time: saat }));
    },
    async randevuIptal(id) {
      denetle(await db.rpc("panel_cancel_appointment", { p_appointment_id: id }));
    },
    async gelmeIsaretle(id, geldi) {
      denetle(await db.rpc("panel_mark_attendance", { p_appointment_id: id, p_attended: geldi }));
    },

    async kuaforler(salonId) {
      return denetle(await db.from("barbers").select("id, name, active, sort_order, photo_path, title").eq("salon_id", salonId).order("sort_order").order("name")) as Kuafor[];
    },
    async kuaforKaydet(salonId, x) {
      const alan = { name: x.name.trim().replace(/\s+/g, " "), title: x.title?.trim().replace(/\s+/g, " ") || null };
      if (alan.name.length < 2 || alan.name.length > 60) throw new PanelHatasi("INVALID_NAME", hataMetni("INVALID_NAME"));
      let id = x.id;
      if (!id) {
        id = (denetle(await db.from("barbers").insert({ salon_id: salonId, name: alan.name, sort_order: 0 }).select("id")) as { id: string }[])[0]?.id;
        if (alan.title) degisti(await db.from("barbers").update({ title: alan.title }).eq("id", id).select("id"));
      } else degisti(await db.from("barbers").update(alan).eq("id", id).select("id"));
      vitriniYenile();
      return id!;
    },
    async kuaforAktiflik(salonId, x, aktif) {
      degisti(await db.from("barbers").update({ active: aktif }).eq("id", x.id).select("id"));
      if (!aktif) {
        // Web ile aynı: pasife alınanın fotoğrafı ve panel hesabı silinir.
        if (x.photo_path) await k.kuaforFoto(salonId, x, null);
        await k.hesapKapat(x.id);
      }
      vitriniYenile();
    },
    async kuaforFoto(salonId, x, d) {
      let yol: string | null = null;
      if (d) {
        yol = `${salonId}/${x.id}/${rastgele()}.${uzanti(d)}`;
        await yukle("barber-photos", yol, d, 200 * 1024, "86400");
      }
      const r = await db.from("barbers").update({
        photo_path: yol, photo_consent_at: yol ? new Date().toISOString() : null,
        photo_consent_version: yol ? FOTO_ONAY_SURUMU : null, photo_consent_by: yol ? await kullanici() : null,
      }).eq("id", x.id).select("id");
      if (r.error && yol) await db.storage.from("barber-photos").remove([yol]);
      degisti(r);
      if (x.photo_path) await db.storage.from("barber-photos").remove([x.photo_path]);
      vitriniYenile();
    },
    async hesaplar() {
      return (await sunucu("GET", "hesap")) as Record<string, string>;
    },
    async hesapAc(kuafor, eposta, sifre) {
      await sunucu("POST", "hesap", { kuafor, eposta, sifre });
    },
    async hesapKapat(kuafor) {
      await sunucu("DELETE", `hesap?kuafor=${kuafor}`);
    },

    async hizmetVerisi(salonId) {
      const [h, kt, c, f] = await Promise.all([
        db.from("services").select("id, name, category_id, active, sort_order").eq("salon_id", salonId).order("sort_order").order("name"),
        db.from("service_categories").select("id, name").order("sort"),
        db.from("service_conflicts").select("service_a, service_b").eq("salon_id", salonId),
        db.from("barber_services").select("barber_id, service_id, price").eq("salon_id", salonId),
      ]);
      return {
        hizmetler: denetle(h), kategoriler: denetle(kt), cakismalar: denetle(c),
        fiyatlar: denetle(f).map((x) => ({ ...x, price: Number(x.price) })),
      };
    },
    async hizmetKaydet(salonId, x) {
      const name = x.name.trim().replace(/\s+/g, " ");
      if (name.length < 2 || name.length > 80) throw new PanelHatasi("INVALID_INPUT", hataMetni("INVALID_INPUT"));
      const mevcut = denetle(await db.from("services").select("id, name").eq("salon_id", salonId)) as { id: string; name: string }[];
      if (mevcut.some((m) => m.id !== x.id && m.name.toLocaleLowerCase("tr") === name.toLocaleLowerCase("tr"))) {
        throw new PanelHatasi("SERVICE_EXISTS", hataMetni("SERVICE_EXISTS"));
      }
      const alan = { name, category_id: x.category_id, duration_minutes: BALONCUK_DK };
      if (x.id) {
        degisti(await db.from("services").update(alan).eq("id", x.id).select("id"));
        vitriniYenile();
        return x.id;
      }
      const id = (denetle(await db.from("services").insert({ salon_id: salonId, ...alan }).select("id")) as { id: string }[])[0].id;
      const cakisan = varsayilanCakisanlar(name, mevcut);
      if (cakisan.length) await k.cakismaKaydet(id, cakisan);
      vitriniYenile();
      return id;
    },
    async hizmetAktiflik(id, active) {
      degisti(await db.from("services").update({ active }).eq("id", id).select("id"));
      vitriniYenile();
    },
    async cakismaKaydet(id, digerleri) {
      const r = await db.rpc("panel_set_service_conflicts", { p_service_id: id, p_other_ids: digerleri });
      if (r.error) firlat(r.error);
      vitriniYenile();
    },
    async fiyatKaydet(salonId, kuafor, hizmet, fiyat) {
      if (fiyat === null) {
        const r = await db.from("barber_services").delete().eq("barber_id", kuafor).eq("service_id", hizmet);
        if (r.error) firlat(r.error);
      } else {
        if (!Number.isFinite(fiyat) || fiyat < 0 || fiyat > 1_000_000) throw new PanelHatasi("INVALID_INPUT", hataMetni("INVALID_INPUT"));
        degisti(await db.from("barber_services").upsert({ barber_id: kuafor, service_id: hizmet, salon_id: salonId, price: Math.round(fiyat * 100) / 100 }).select("price"));
      }
      vitriniYenile();
    },

    async saatVerisi(ids, gunden) {
      if (!ids.length) return { haftalik: [], ekler: [], izinler: [] };
      const [h, e, i] = await Promise.all([
        db.from("working_hours").select("barber_id, weekday, start_time, end_time").in("barber_id", ids).order("weekday").order("start_time"),
        db.from("hours_overrides").select("id, barber_id, day, start_time, end_time").in("barber_id", ids).gte("day", gunden).order("day").order("start_time"),
        db.from("time_off").select("id, barber_id, period").in("barber_id", ids).filter("period", "ov", `[${gunden}T00:00:00Z,infinity)`),
      ]);
      return { haftalik: denetle(h), ekler: denetle(e), izinler: denetle(i) };
    },
    async haftalikKaydet(kuafor, araliklar) {
      const r = await db.rpc("panel_set_working_hours", { p_barber_id: kuafor, p_ranges: araliklar });
      if (r.error) firlat(r.error);
      vitriniYenile();
    },
    async izinEkle(ids, bas, son) {
      degisti(await db.from("time_off").insert(ids.map((id) => ({ barber_id: id, period: `[${bas},${son})` }))).select("id"));
    },
    async izinSil(id) {
      degisti(await db.from("time_off").delete().eq("id", id).select("id"));
    },
    async ekSaatEkle(kuafor, day, start_time, end_time) {
      degisti(await db.from("hours_overrides").insert({ barber_id: kuafor, day, start_time, end_time }).select("id"));
    },
    async ekSaatSil(id) {
      degisti(await db.from("hours_overrides").delete().eq("id", id).select("id"));
    },

    async salonBilgisi(id) {
      return denetle(await db.from("salons").select(SALON_ALANLARI).eq("id", id).single());
    },
    async salonKaydet(id, b) {
      degisti(await db.from("salons").update(b).eq("id", id).select("id"));
      vitriniYenile();
    },
    async konumKaydet(id, x) {
      denetle(await db.rpc("panel_set_salon_location", { p_salon_id: id, p_address: x.address, p_city: x.city, p_maps_url: x.maps_url }));
      vitriniYenile();
    },
    async salonFotolari(id) {
      return denetle(await db.from("salon_photos").select("id, path").eq("salon_id", id).order("sort_order").order("created_at"));
    },
    async salonFotoEkle(id, d, kisiVar) {
      const son = denetle(await db.from("salon_photos").select("sort_order").eq("salon_id", id).order("sort_order", { ascending: false }).limit(1)) as { sort_order: number }[];
      const yol = `${id}/${rastgele()}.${uzanti(d)}`;
      await yukle("salon-photos", yol, d, 500 * 1024, "300");
      const r = await db.from("salon_photos").insert({
        salon_id: id, path: yol, sort_order: Math.min(1000, (son[0]?.sort_order ?? -1) + 1),
        consent_version: `${SALON_FOTO_ONAY_SURUMU}:kisi-${kisiVar ? "var" : "yok"}`, consent_by: await kullanici(),
      });
      if (r.error) {
        await db.storage.from("salon-photos").remove([yol]);
        firlat(r.error);
      }
      vitriniYenile();
    },
    async salonFotoSil(id, f) {
      degisti(await db.from("salon_photos").delete().eq("id", f.id).eq("salon_id", id).select("id"));
      await db.storage.from("salon-photos").remove([f.path]);
      vitriniYenile();
    },
    async salonFotoSirala(id, sirali) {
      for (const [i, f] of sirali.entries()) {
        const r = await db.from("salon_photos").update({ sort_order: i }).eq("id", f).eq("salon_id", id);
        if (r.error) firlat(r.error);
      }
      vitriniYenile();
    },
    async salonGorsel(id, tur, d) {
      const sutun = tur === "logo" ? "logo_path" : "cover_path";
      const eski = (denetle(await db.from("salons").select("logo_path, cover_path").eq("id", id).single()) as Record<string, string | null>)[sutun];
      let yol: string | null = null;
      if (d) {
        yol = `${id}/${tur === "logo" ? "logo" : "cover"}${rastgele()}.${uzanti(d)}`;
        await yukle("salon-photos", yol, d, 500 * 1024, "300");
      }
      const r = await db.from("salons").update({ [sutun]: yol }).eq("id", id).select("id");
      if (r.error && yol) await db.storage.from("salon-photos").remove([yol]);
      degisti(r);
      if (eski) await db.storage.from("salon-photos").remove([eski]);
      vitriniYenile();
    },
    fotoAdresi: (kova, yol) => (yol ? `${url}/storage/v1/object/public/${kova}/${yol}` : null),

    async uyelik() {
      const u = (denetle(await db.rpc("panel_uyelik")) as { paid_until: string; lapsed: boolean; setup: boolean; review_requested_at: string | null; on_trial: boolean; has_apple: boolean }[])[0];
      if (!u) throw new PanelHatasi("NOT_OWNER", hataMetni("NOT_OWNER"));
      return { bitis: u.paid_until, kapali: u.lapsed, hazirlik: u.setup, yayinIstendi: u.review_requested_at !== null, deneme: u.on_trial, apple: u.has_apple };
    },
    async uyelikIsle(makbuz) {
      return String((await sunucu("POST", "uyelik", { makbuz })).bitis);
    },
    async yayinIste() {
      denetle(await db.rpc("panel_yayin_iste"));
    },

    async silmeOnizle() {
      return (denetle(await db.rpc("salon_delete_preview")) ?? []) as SilinecekRandevu[];
    },
    async silmeIste() {
      const r = await db.rpc("salon_delete_request");
      if (r.error) firlat(r.error);
      vitriniYenile();
    },
    async silmeIptal() {
      const r = await db.rpc("salon_delete_cancel");
      if (r.error) firlat(r.error);
      vitriniYenile();
    },

    async cihazKaydet(salonId, anahtar, apns, ortam, ayar) {
      const r = await db.rpc("mobil_cihaz_kaydet", {
        p_salon_id: salonId, p_device_key: anahtar, p_apns_token: apns, p_apns_env: ortam, p_consent_version: MOBIL_RIZA_SURUMU, p_ayar: ayar,
      });
      if (r.error) firlat(r.error);
    },
    async canliBildir(anahtar, tur, jeton, durum) {
      const r = await db.rpc("mobil_canli_bildir", { p_device_key: anahtar, p_tur: tur, p_token: jeton, p_durum: durum ?? null });
      if (r.error) firlat(r.error);
    },
    async cihazSil(anahtar) {
      const r = await db.rpc("mobil_cihaz_sil", { p_device_key: anahtar });
      if (r.error) firlat(r.error);
    },
  };
  return k;
}
