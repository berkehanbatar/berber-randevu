"use server";

import { refresh, revalidatePath, updateTag } from "next/cache";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { randevuBildir } from "@/lib/bildirim";
import { yoneticiOturumu, yoneticiMi, panelOturumu, AY_SECENEKLERI } from "@/lib/panel";
import { SALON_ETIKETI } from "@/lib/veri";
import { metin, hataMetni } from "@/lib/metinler";
import { gunEtiketi, tamTarih } from "@/lib/zaman";
import type { Durum } from "../../actions";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Yönetici: elle alınan üyelik ödemesini kaydeder. Yetkiyi asıl admin_record_payment (is_admin) uygular.
export async function odemeKaydet(_o: Durum, fd: FormData): Promise<Durum> {
  const { db } = await yoneticiOturumu();
  const salonId = String(fd.get("salon_id") ?? "");
  const ay = Number(fd.get("ay"));
  const tutarYazi = String(fd.get("tutar") ?? "").trim().replace(",", ".");
  const tutar = tutarYazi === "" ? null : Number(tutarYazi);
  const not = String(fd.get("not") ?? "").trim().slice(0, 200);
  if (!UUID.test(salonId) || !(AY_SECENEKLERI as readonly number[]).includes(ay)) return { ok: false, mesaj: hataMetni("INVALID_INPUT") };
  if (tutar !== null && !(Number.isFinite(tutar) && tutar >= 0 && tutar < 1e8)) return { ok: false, mesaj: hataMetni("INVALID_INPUT") };

  const { data, error } = await db.rpc("admin_record_payment", {
    p_salon_id: salonId,
    p_months: ay,
    p_amount: tutar,
    p_note: not || null,
  });
  if (error) return { ok: false, mesaj: hataMetni(error.message === "NOT_ADMIN" ? "NOT_OWNER" : "GENEL") };
  updateTag(SALON_ETIKETI); // yeniden açılan salon listeye dönsün
  refresh();
  return { ok: true, mesaj: metin.yonetim.kaydedildi(`${gunEtiketi(data as string).tarih} ${(data as string).slice(0, 4)}`) };
}

// Yönetici: uygulamadan açılan salonu yayına alır ya da geri çevirir (migration 59, is_admin).
export async function yayinKarar(_o: Durum, fd: FormData): Promise<Durum> {
  const { db } = await yoneticiOturumu();
  const m = metin.yonetim.yayin;
  const salonId = String(fd.get("salon_id") ?? "");
  const karar = String(fd.get("karar") ?? "");
  if (!UUID.test(salonId) || (karar !== "onay" && karar !== "geri")) return { ok: false, mesaj: hataMetni("INVALID_INPUT") };
  const { data, error } = await db.rpc("admin_yayin_karar", { p_salon_id: salonId, p_onay: karar === "onay" });
  if (error) return { ok: false, mesaj: hataMetni(error.message === "NOT_ADMIN" ? "NOT_OWNER" : "GENEL") };
  if (karar === "onay") updateTag(SALON_ETIKETI); // salon listeye girsin
  refresh();
  const bitis = data as string | null;
  return { ok: true, mesaj: bitis ? m.onaylandi(`${gunEtiketi(bitis).tarih} ${bitis.slice(0, 4)}`) : m.cevrildi };
}

// Yönetici: salona 60 dakikalık destek erişimi (migration 32). Yetkiyi admin_access_start (is_admin) uygular.
export async function erisimBaslat(_o: Durum, fd: FormData): Promise<Durum> {
  const { db } = await yoneticiOturumu();
  const salonId = String(fd.get("salon_id") ?? "");
  const gerekce = String(fd.get("gerekce") ?? "").trim();
  const telefonGibi = /[0-9]{7}/.test(gerekce.replace(/[\s().-]/g, ""));
  if (!UUID.test(salonId) || gerekce.length < 10 || gerekce.length > 300 || telefonGibi) return { ok: false, mesaj: hataMetni("INVALID_INPUT") };
  const { error } = await db.rpc("admin_access_start", { p_salon_id: salonId, p_reason: gerekce });
  if (error) return { ok: false, mesaj: hataMetni(error.message === "NOT_ADMIN" ? "NOT_OWNER" : error.message === "INVALID_INPUT" ? "INVALID_INPUT" : "GENEL") };
  revalidatePath("/panel", "layout"); // menü ve şerit salona göre yeniden çizilsin
  redirect("/panel");
}

// Erişimi bitir. Erişim sürerken yoneticiOturumu yerine doğrudan oturum: yalnız kendi erişimini kapatır.
export async function erisimBitir(): Promise<void> {
  const { db } = await panelOturumu();
  if (!(await yoneticiMi(db))) redirect("/panel");
  const { error } = await db.rpc("admin_access_end");
  if (error) throw new Error("admin_access_end: " + error.message);
  revalidatePath("/panel", "layout");
  redirect("/panel/yonetim");
}

// Yönetici: kural ihlali yapan müşterinin numarasını yasaklar (migration 41). Yetkiyi admin_block_phone
// (is_admin) uygular; numara veritabanında normalize edilip yalnız karma özeti saklanır.
export async function numaraYasakla(_o: Durum, fd: FormData): Promise<Durum> {
  const { db } = await yoneticiOturumu();
  const telefon = String(fd.get("telefon") ?? "").slice(0, 40);
  const gerekce = String(fd.get("gerekce") ?? "").trim().slice(0, 300);
  if (gerekce.length < 10) return { ok: false, mesaj: hataMetni("INVALID_INPUT") };
  const { data, error } = await db.rpc("admin_block_phone", { p_phone: telefon, p_reason: gerekce });
  if (error) {
    const kod =
      error.message === "NOT_ADMIN" ? "NOT_OWNER" : ["INVALID_PHONE", "INVALID_INPUT"].includes(error.message) ? error.message : "GENEL";
    return { ok: false, mesaj: hataMetni(kod) };
  }
  // Yasakla iptal edilen ileri tarihli randevular (migration 42): salon personeline iptal bildirimi.
  const iptaller = ((data ?? []) as { appointment_id: string }[]).map((r) => r.appointment_id);
  if (iptaller.length) after(() => Promise.all(iptaller.map((id) => randevuBildir(id, "iptal"))));
  refresh();
  return { ok: true, mesaj: metin.yonetim.yasak.eklendi(iptaller.length) };
}

// Yasaklamadan önce numaranın son 10 randevusu (migration 49). Numara URL'ye yazılmaz, yalnız
// form gövdesiyle gider; sonuç ad içermez.
export async function numaraGecmisi(_o: Durum, fd: FormData): Promise<Durum> {
  const { db } = await yoneticiOturumu();
  const telefon = String(fd.get("telefon") ?? "").slice(0, 40);
  const { data, error } = await db.rpc("admin_phone_history", { p_phone: telefon });
  if (error) {
    const kod = error.message === "NOT_ADMIN" ? "NOT_OWNER" : error.message === "INVALID_PHONE" ? "INVALID_PHONE" : "GENEL";
    return { ok: false, mesaj: hataMetni(kod) };
  }
  const m = metin.yonetim.yasak;
  const satirlar = (data ?? []) as { salon: string; starts_at: string; source: string; status: string }[];
  if (!satirlar.length) return { ok: true, mesaj: m.gecmisYok };
  const durum = metin.yonet.durum as Record<string, string>;
  return {
    ok: true,
    mesaj: [
      m.gecmisBaslik(satirlar.length),
      ...satirlar.map((r) =>
        m.gecmisSatir(r.salon, tamTarih(r.starts_at, "Europe/Istanbul"), m.kaynak[r.source] ?? r.source, durum[r.status] ?? r.status),
      ),
    ].join("\n"),
  };
}

export async function yasakKaldir(_o: Durum, fd: FormData): Promise<Durum> {
  const { db } = await yoneticiOturumu();
  const id = String(fd.get("id") ?? "");
  if (!UUID.test(id)) return { ok: false, mesaj: hataMetni("INVALID_INPUT") };
  const { error } = await db.rpc("admin_unblock_phone", { p_id: id });
  if (error) return { ok: false, mesaj: hataMetni(error.message === "NOT_ADMIN" ? "NOT_OWNER" : "GENEL") };
  refresh();
  return { ok: true, mesaj: metin.yonetim.yasak.kaldirildi };
}
