import type {
  Ben, BildirimAyari, CanliDurum, Dosya, HizmetVerisi, Kuafor, Randevu, SaatVerisi, SalonBilgisi, SalonFoto, SilinecekRandevu, YeniRandevu, KayitBilgisi, Uyelik, YonetimSalonu, ErisimKaydi, Odeme,
} from "./tipler";

// Yalnız platform yöneticisi. Yetkiyi her çağrıda veritabanı denetler (is_admin).
export interface YonetimKaynagi {
  salonlar(): Promise<YonetimSalonu[]>;
  gir(salonId: string): Promise<void>; // o salona sahip yetkisiyle girer; öncekinden çıkar
  bitir(): Promise<void>;
  kayitlar(): Promise<ErisimKaydi[]>;
  odemeler(salonId: string): Promise<Odeme[]>;
  odemeKaydet(salonId: string, ay: number, tutar: number | null, not: string | null): Promise<string>; // yeni bitiş günü
  yayinKarar(salonId: string, onay: boolean): Promise<void>;
}

// Uygulamanın bütün veri işlemleri. İki uygulaması var: supabase.ts (gerçek) ve demo.ts (cihazda
// örnek veri; App Store incelemesi ve tanıtım için, hiçbir sunucuya bağlanmaz).
export interface Kaynak {
  demo: boolean;
  yonetim: YonetimKaynagi | null;
  ben(): Promise<Ben | null>; // null = oturum yok
  giris(eposta: string, sifre: string, dogrulama: string): Promise<void>;
  kodDogrula(kod: string): Promise<void>; // yönetici 2 adımlı doğrulama
  kayit(b: KayitBilgisi, dogrulama: string): Promise<boolean>; // true = oturum da açıldı
  cikis(): Promise<void>;
  sifreDegistir(mevcut: string, yeni: string, dogrulama: string): Promise<void>;
  hesabimiSil(): Promise<void>;

  randevular(salonId: string, basIso: string, sonIso: string): Promise<Randevu[]>;
  randevuEkle(r: YeniRandevu): Promise<string>;
  kapidanGeldi(hizmetler: string[], kuafor: string, saat: string | null): Promise<void>; // saat: "14:15", null = şimdi
  randevuTasi(id: string, kuafor: string, gun: string, saat: string): Promise<void>;
  randevuIptal(id: string): Promise<void>;
  gelmeIsaretle(id: string, geldi: boolean): Promise<void>;

  kuaforler(salonId: string): Promise<Kuafor[]>;
  kuaforKaydet(salonId: string, k: { id?: string; name: string; title: string | null }): Promise<string>;
  kuaforAktiflik(salonId: string, k: Kuafor, aktif: boolean): Promise<void>;
  kuaforFoto(salonId: string, k: Kuafor, dosya: Dosya | null): Promise<void>;
  hesaplar(): Promise<Record<string, string>>;
  hesapAc(kuafor: string, eposta: string, sifre: string): Promise<void>;
  hesapKapat(kuafor: string): Promise<void>;

  hizmetVerisi(salonId: string): Promise<HizmetVerisi>;
  hizmetKaydet(salonId: string, h: { id?: string; name: string; category_id: number }): Promise<string>;
  hizmetAktiflik(id: string, aktif: boolean): Promise<void>;
  cakismaKaydet(id: string, digerleri: string[]): Promise<void>;
  fiyatKaydet(salonId: string, kuafor: string, hizmet: string, fiyat: number | null): Promise<void>;

  saatVerisi(kuaforler: string[], gunden: string): Promise<SaatVerisi>;
  haftalikKaydet(kuafor: string, araliklar: { weekday: number; start: string; end: string }[]): Promise<void>;
  izinEkle(kuaforler: string[], basIso: string, sonIso: string): Promise<void>;
  izinSil(id: string): Promise<void>;
  ekSaatEkle(kuafor: string, gun: string, bas: string, son: string): Promise<void>;
  ekSaatSil(id: string): Promise<void>;

  salonBilgisi(salonId: string): Promise<SalonBilgisi>;
  salonKaydet(salonId: string, b: Partial<SalonBilgisi>): Promise<void>;
  konumKaydet(salonId: string, k: { address: string | null; city: string; maps_url: string | null }): Promise<void>;
  salonFotolari(salonId: string): Promise<SalonFoto[]>;
  salonFotoEkle(salonId: string, dosya: Dosya, kisiVar: boolean): Promise<void>;
  salonFotoSil(salonId: string, f: SalonFoto): Promise<void>;
  salonFotoSirala(salonId: string, sirali: string[]): Promise<void>;
  salonGorsel(salonId: string, tur: "logo" | "kapak", dosya: Dosya | null): Promise<void>;
  fotoAdresi(kova: "barber-photos" | "salon-photos", yol: string | null): string | null;

  uyelik(): Promise<Uyelik>;
  uyelikIsle(makbuz: string): Promise<string>; // App Store makbuzu -> yeni bitiş günü
  yayinIste(): Promise<void>;

  silmeOnizle(): Promise<SilinecekRandevu[]>;
  silmeIste(): Promise<void>;
  silmeIptal(): Promise<void>;

  cihazKaydet(salonId: string, anahtar: string, apns: string, ortam: "production" | "sandbox", ayar: BildirimAyari): Promise<void>;
  canliBildir(anahtar: string, tur: "baslat" | "etkinlik" | "bitti", jeton: string | null, durum?: CanliDurum): Promise<void>;
  cihazSil(anahtar: string): Promise<void>;
}
