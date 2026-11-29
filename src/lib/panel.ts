import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { oturumIstemcisi } from "@/lib/supabase/oturum";
import type { Fiyat } from "@/lib/fiyat";
import type { Cakisma } from "@/lib/cakisma";

// Panel veri erişim katmanı. Her okuma/yazma önce panelOturumu() ile oturumu doğrular;
// sorgular sahibin oturumuyla çalışır, yani RLS başka salonun verisini zaten döndürmez.

export type PanelSalon = { id: string; slug: string; name: string; timezone: string; active: boolean };

export const panelOturumu = cache(async () => {
  await connection(); // oturum her istekte yeniden okunur (Supabase içeride saat kullanır)
  const db = await oturumIstemcisi();
  const { data } = await db.auth.getUser();
  if (!data.user) redirect("/panel/giris");
  const { data: salonlar, error } = await db.rpc("panel_my_salons");
  if (error) throw new Error("panel_my_salons: " + error.message);
  const salon = ((salonlar ?? []) as PanelSalon[])[0] ?? null;
  return { db, kullaniciId: data.user.id, eposta: data.user.email ?? "", salon };
});

// Salonu olmayan hesap paneli kullanamaz.
export async function panelSalonu() {
  const o = await panelOturumu();
  if (!o.salon) redirect("/panel/giris?salon=yok");
  return { db: o.db, salon: o.salon };
}

export type PanelBerber = { id: string; name: string; active: boolean; sort_order: number; photo_path: string | null };
export type PanelHizmet = { id: string; name: string; category_id: number; active: boolean; sort_order: number };
export type Kategori = { id: number; name: string };

export async function berberleriGetir(): Promise<PanelBerber[]> {
  const { db, salon } = await panelSalonu();
  const { data, error } = await db
    .from("barbers")
    .select("id, name, active, sort_order, photo_path")
    .eq("salon_id", salon.id)
    .order("sort_order")
    .order("name");
  if (error) throw new Error(error.message);
  return data;
}

export async function hizmetleriGetir(): Promise<PanelHizmet[]> {
  const { db, salon } = await panelSalonu();
  const { data, error } = await db
    .from("services")
    .select("id, name, category_id, active, sort_order")
    .eq("salon_id", salon.id)
    .order("sort_order")
    .order("name");
  if (error) throw new Error(error.message);
  return data;
}

export async function kategorileriGetir(): Promise<Kategori[]> {
  const { db } = await panelSalonu();
  const { data, error } = await db.from("service_categories").select("id, name").order("sort");
  if (error) throw new Error(error.message);
  return data;
}

// Salonun berber fiyatları (fiyatı olmayan hizmeti o berber yapmaz).
export async function fiyatlariGetir(): Promise<Fiyat[]> {
  const { db, salon } = await panelSalonu();
  const { data, error } = await db
    .from("barber_services")
    .select("barber_id, service_id, price")
    .eq("salon_id", salon.id);
  if (error) throw new Error(error.message);
  return data.map((f) => ({ ...f, price: Number(f.price) }));
}

// Salonun birlikte seçilemeyen hizmet çiftleri.
export async function cakismalariGetir(): Promise<Cakisma[]> {
  const { db, salon } = await panelSalonu();
  const { data, error } = await db.from("service_conflicts").select("service_a, service_b").eq("salon_id", salon.id);
  if (error) throw new Error(error.message);
  return data;
}

export type CalismaSaati = { id: string; barber_id: string; weekday: number; start_time: string; end_time: string };
export type Izin = { id: string; barber_id: string; period: string };

export async function saatleriGetir(berberIdleri: string[]) {
  const { db } = await panelSalonu();
  if (berberIdleri.length === 0) return { saatler: [] as CalismaSaati[], izinler: [] as Izin[] };
  const [s, i] = await Promise.all([
    db
      .from("working_hours")
      .select("id, barber_id, weekday, start_time, end_time")
      .in("barber_id", berberIdleri)
      .order("weekday")
      .order("start_time"),
    // Bitmiş izinler listelenmez.
    db
      .from("time_off")
      .select("id, barber_id, period")
      .in("barber_id", berberIdleri)
      .filter("period", "ov", `[${new Date().toISOString()},infinity)`)
      .order("created_at"),
  ]);
  if (s.error) throw new Error(s.error.message);
  if (i.error) throw new Error(i.error.message);
  return { saatler: s.data as CalismaSaati[], izinler: i.data as Izin[] };
}

export type PanelRandevu = {
  id: string;
  barber_id: string;
  service_id: string;
  starts_at: string;
  ends_at: string;
  status: "confirmed" | "cancelled" | "completed" | "no_show";
  source: "online" | "phone";
  price: number | null;
  customer_name: string | null;
  customer_phone: string | null;
  hizmet: string;
  berber: string;
};

export async function randevulariGetir(basIso: string, sonIso: string, berberId: string | null) {
  const { db, salon } = await panelSalonu();
  let q = db
    .from("appointments")
    .select(
      "id, barber_id, service_id, starts_at, ends_at, status, source, price, customer_name, customer_phone, appointment_services(name), barbers(name)",
    )
    .eq("salon_id", salon.id)
    .gte("starts_at", basIso)
    .lt("starts_at", sonIso)
    .order("starts_at");
  if (berberId) q = q.eq("barber_id", berberId);
  const { data, error } = await q;
  if (error) throw new Error(error.message);
  type Satir = Omit<PanelRandevu, "hizmet" | "berber"> & {
    appointment_services: { name: string }[] | null;
    barbers: { name: string } | null;
  };
  return (data as unknown as Satir[]).map(({ appointment_services, barbers, ...r }) => ({
    ...r,
    price: r.price === null ? null : Number(r.price),
    hizmet: (appointment_services ?? []).map((x) => x.name).sort().join(", "),
    berber: barbers?.name ?? "",
  })) satisfies PanelRandevu[];
}

// Güne özel düzenleme: berberin o günle kesişen izinleri ve dolu randevu aralıkları.
export async function gunDurumu(berberId: string, basIso: string, sonIso: string) {
  const { db } = await panelSalonu();
  const [i, r] = await Promise.all([
    db
      .from("time_off")
      .select("id, barber_id, period")
      .eq("barber_id", berberId)
      .filter("period", "ov", `[${basIso},${sonIso})`),
    db
      .from("appointments")
      .select("starts_at, ends_at")
      .eq("barber_id", berberId)
      .neq("status", "cancelled")
      .lt("starts_at", sonIso)
      .gt("ends_at", basIso),
  ]);
  if (i.error) throw new Error(i.error.message);
  if (r.error) throw new Error(r.error.message);
  return { izinler: i.data as Izin[], randevular: r.data as { starts_at: string; ends_at: string }[] };
}
