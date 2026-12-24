export type Rol = "sahip" | "kuafor";
export type Durum = "confirmed" | "cancelled" | "completed" | "no_show";

export type Salon = { id: string; slug: string; name: string; timezone: string; setup: boolean };
// durum: "acik" dışındakilerde panel ekranları açılmaz, yalnız açıklama gösterilir.
export type Ben = {
  kullaniciId: string;
  eposta: string;
  durum: "acik" | "pasif" | "suresi-doldu" | "silinecek" | "salon-yok";
  salon: Salon | null;
  rol: Rol;
  kuaforId: string | null;
  sifreDegismeli: boolean;
  kodGerekli: boolean; // 2 adımlı doğrulama açık, bu oturumda kod girilmedi (migration 63)
  yonetici: boolean; // platform yöneticisi (profiles.role = 'admin')
  yoneticiErisimi: boolean; // yönetici şu an başkasının salonunda
  uyelikBitis: string | null;
  silinmeTarihi: string | null;
};

// Yönetim ekranı (migration 60)
export type YonetimSalonu = {
  id: string; name: string; slug: string; city: string | null; phone: string | null; owner_name: string | null; active: boolean; setup: boolean; lapsed: boolean;
  paid_until: string; delete_after: string | null; review_requested_at: string | null; barbers: number; mine: boolean;
};
export type ErisimKaydi = { id: number; salon: string; started_at: string; ended_at: string | null; changes: { tbl: string; op: string; n: number }[] };
export type Odeme = { id: string; months: number; amount: number | null; note: string | null; period_from: string; period_to: string };

// Sahibin üyelik durumu (panel_uyelik, migration 59). bitis: ödenmiş son gün.
export type Uyelik = { bitis: string; kapali: boolean; hazirlik: boolean; yayinIstendi: boolean; deneme: boolean; apple: boolean };
export type KayitBilgisi = { ad: string; salon: string; sehir: string; telefon: string; eposta: string; sifre: string; okudum: boolean };

export type Randevu = {
  id: string;
  barber_id: string;
  starts_at: string;
  ends_at: string;
  status: Durum;
  source: "online" | "phone" | "walk_in";
  price: number | null;
  customer_name: string | null;
  customer_phone: string | null;
  created_at: string;
  hizmetler: string[];
};

export type Kuafor = { id: string; name: string; title: string | null; active: boolean; sort_order: number; photo_path: string | null };
export type Hizmet = { id: string; name: string; category_id: number; active: boolean; sort_order: number };
export type FiyatSatiri = { barber_id: string; service_id: string; price: number };
export type HizmetVerisi = {
  hizmetler: Hizmet[];
  kategoriler: { id: number; name: string }[];
  cakismalar: { service_a: string; service_b: string }[];
  fiyatlar: FiyatSatiri[];
};

export type HaftalikSaat = { barber_id: string; weekday: number; start_time: string; end_time: string };
export type EkSaat = { id: string; barber_id: string; day: string; start_time: string; end_time: string };
export type Izin = { id: string; barber_id: string; period: string };
export type SaatVerisi = { haftalik: HaftalikSaat[]; ekler: EkSaat[]; izinler: Izin[] };

export type SalonBilgisi = {
  name: string;
  phone: string | null;
  address: string | null;
  city: string;
  maps_url: string | null;
  notice: string | null;
  about: string | null;
  slot_step_minutes: number;
  booking_horizon_days: number;
  min_notice_minutes: number;
  cancel_cutoff_minutes: number;
  logo_path: string | null;
  cover_path: string | null;
};
export type SalonFoto = { id: string; path: string };

export type BildirimAyari = {
  yeni: boolean;
  iptal: boolean;
  degisti: boolean;
  hatirlat: 0 | 5 | 10 | 15 | 30 | 60;
  canli: boolean;
  canliOnce: 15 | 30 | 60 | 90 | 120;
  kuafor: string | null;
};
export const VARSAYILAN_AYAR: BildirimAyari = {
  yeni: true, iptal: true, degisti: true, hatirlat: 15, canli: true, canliOnce: 60, kuafor: null,
};

// Canlı Etkinlik içeriği: migration 58 _mobil_canli_durum ile AYNI alanlar (müşteri adı yok).
export type CanliDurum = {
  faz: "bekliyor" | "koltukta";
  id: string;
  bas: number;
  bit: number;
  hizmet: string;
  kuafor: string;
  sonraki: number | null;
  kalan: number;
};

export type YeniRandevu = { hizmetler: string[]; kuafor: string; gun: string; saat: string; ad: string; telefon: string };
export type Dosya = { baytlar: ArrayBuffer; uri: string };
export type SilinecekRandevu = { id: string; starts_at: string; customer_name: string; customer_phone: string; barber_name: string | null };

// Veritabanı/sunucu hatası: kullanıcıya gösterilecek Türkçe metinle.
export class PanelHatasi extends Error {
  constructor(public kod: string, mesaj: string) {
    super(mesaj);
  }
}
