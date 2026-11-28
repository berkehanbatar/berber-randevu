import "server-only";
import { anonIstemci, yetkiliIstemci } from "@/lib/supabase/sunucu";

export type Salon = {
  id: string;
  slug: string;
  name: string;
  address: string | null;
  phone: string | null;
  city: string;
  timezone: string;
  booking_horizon_days: number;
};
export type Hizmet = { id: string; name: string; duration_minutes: number; price: number };
export type Berber = { id: string; name: string };

const SALON_ALANLARI = "id, slug, name, address, phone, city, timezone, booking_horizon_days";

export async function salonlariGetir(): Promise<Salon[]> {
  const { data, error } = await anonIstemci()
    .from("salons")
    .select(SALON_ALANLARI)
    .eq("active", true)
    .order("name");
  if (error) throw error;
  return data;
}

export async function salonGetir(
  slug: string,
): Promise<{ salon: Salon; hizmetler: Hizmet[]; berberler: Berber[] } | null> {
  const db = anonIstemci();
  const { data: salon, error } = await db
    .from("salons")
    .select(SALON_ALANLARI)
    .eq("slug", slug)
    .eq("active", true)
    .maybeSingle();
  if (error) throw error;
  if (!salon) return null;

  const [h, b] = await Promise.all([
    db
      .from("services")
      .select("id, name, duration_minutes, price")
      .eq("salon_id", salon.id)
      .eq("active", true)
      .order("sort_order")
      .order("name"),
    db
      .from("barbers")
      .select("id, name")
      .eq("salon_id", salon.id)
      .eq("active", true)
      .order("sort_order")
      .order("name"),
  ]);
  if (h.error) throw h.error;
  if (b.error) throw b.error;
  return {
    salon,
    hizmetler: h.data.map((x) => ({ ...x, price: Number(x.price) })),
    berberler: b.data,
  };
}

export type RandevuDetay = {
  appointment_id: string;
  salon_name: string;
  salon_slug: string;
  salon_address: string | null;
  salon_phone: string | null;
  salon_timezone: string;
  service_id: string;
  service_name: string;
  barber_name: string;
  starts_at: string;
  ends_at: string;
  status: "confirmed" | "cancelled" | "completed" | "no_show";
  customer_name: string | null;
  customer_email: string | null;
  changeable: boolean;
};

// Yönetim jetonuyla randevu (jeton = erişim yetkisi). Yalnız sunucuda.
export async function randevuDetayGetir(jeton: string): Promise<RandevuDetay | null> {
  if (!/^[0-9a-f]{64}$/.test(jeton)) return null;
  const { data, error } = await yetkiliIstemci().rpc("get_appointment_by_token", { p_token: jeton });
  if (error) throw error;
  return (data as RandevuDetay[])[0] ?? null;
}
