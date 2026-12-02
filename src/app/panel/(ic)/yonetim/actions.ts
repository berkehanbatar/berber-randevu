"use server";

import { refresh, updateTag } from "next/cache";
import { yoneticiOturumu, AY_SECENEKLERI } from "@/lib/panel";
import { SALON_ETIKETI } from "@/lib/veri";
import { metin, hataMetni } from "@/lib/metinler";
import { gunEtiketi } from "@/lib/zaman";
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
