import { cakismaHaritasi, gunAnahtari, gunBaslangici, gunEkle, dakika, hataMetni, isoGun, varsayilanCakisanlar } from "@/site";
import type { Kaynak } from "./kaynak";
import { PanelHatasi, type Ben, type Durum, type EkSaat, type FiyatSatiri, type HaftalikSaat, type Hizmet, type Izin, type Kuafor, type Randevu, type Rol, type SalonBilgisi, type SalonFoto } from "./tipler";

// Demo modu: bütün veriler uydurma ve yalnız bellekte. Hiçbir sunucuya istek gitmez, uygulama
// kapanınca sıfırlanır. Telefon numaraları gerçek değildir (0500 000 xx xx).
const TZ = "Europe/Istanbul";
const hata = (kod: string): never => {
  throw new PanelHatasi(kod, hataMetni(kod));
};
let sayac = 0;
const kimlik = () => `demo-${++sayac}`;

const ADLAR = ["Mert Aydın", "Emre Kaya", "Burak Şahin", "Can Demir", "Oğuz Çelik", "Kerem Yıldız", "Serkan Arslan", "Umut Koç", "Tolga Kurt", "Onur Özdemir", "Barış Aslan", "Deniz Polat", "Kaan Erdoğan", "Efe Güneş", "Yusuf Kılıç", "Arda Doğan"];
// Uydurma ad havuzu: liste gerçek bir salondaki gibi kalabalık görünsün.
for (const ad of ["Ahmet", "Murat", "Hasan", "Eren", "Furkan", "Gökhan", "İlker", "Kadir", "Levent", "Orhan"])
  for (const soyad of ["Yılmaz", "Çetin", "Şimşek", "Korkmaz", "Aksoy", "Taş", "Bulut", "Ergin"]) ADLAR.push(`${ad} ${soyad}`);

// rol: aynı örnek salon sahibin ya da kuaför Selim'in gözünden.
export function demoKaynagi(rol: Rol = "sahip"): Kaynak {
  const simdi = Date.now();
  const bugun = gunAnahtari(new Date(simdi), TZ);
  let acik = true;
  const kuaforler: Kuafor[] = [
    { id: "k1", name: "Hakan Usta", title: "Usta", active: true, sort_order: 0, photo_path: null },
    { id: "k2", name: "Selim", title: "Kalfa", active: true, sort_order: 1, photo_path: null },
  ];
  const hizmetler: Hizmet[] = [
    { id: "h1", name: "Saç kesimi", category_id: 1, active: true, sort_order: 0 },
    { id: "h2", name: "Sakal tıraşı", category_id: 2, active: true, sort_order: 1 },
    { id: "h3", name: "Saç + sakal", category_id: 6, active: true, sort_order: 2 },
    { id: "h4", name: "Saç yıkama", category_id: 1, active: true, sort_order: 3 },
    { id: "h5", name: "Cilt bakımı", category_id: 3, active: true, sort_order: 4 },
  ];
  let fiyatlar: FiyatSatiri[] = kuaforler.flatMap((k, i) => [500, 300, 700, 100, 600].map((p, j) => ({ barber_id: k.id, service_id: hizmetler[j].id, price: p - i * 50 })));
  let cakismalar = [{ service_a: "h1", service_b: "h3" }, { service_a: "h2", service_b: "h3" }];
  let haftalik: HaftalikSaat[] = kuaforler.flatMap((k) => [1, 2, 3, 4, 5, 6, 7].map((g) => ({ barber_id: k.id, weekday: g, start_time: "09:00:00", end_time: "21:00:00" })));
  let ekler: EkSaat[] = [];
  const ogle = Date.parse(gunBaslangici(gunEkle(bugun, 1), TZ)) + 780 * 60_000; // yarın 13:00–14:00 kapalı
  let izinler: Izin[] = [{ id: "i1", barber_id: "k1", period: `[${new Date(ogle).toISOString()},${new Date(ogle + 3_600_000).toISOString()})` }];
  const hesaplar: Record<string, string> = { k2: "selim@ornek.com" };
  let fotolar: SalonFoto[] = [];
  const salon: SalonBilgisi = {
    name: "Demo Salon", phone: "+902160000000", address: "Örnek Mah. Demo Cad. No: 1", city: "İstanbul", maps_url: null,
    notice: "Randevundan 5 dakika önce gel.", about: "Bu, uygulamayı tanıtan örnek bir salondur.", slot_step_minutes: 30,
    booking_horizon_days: 30, min_notice_minutes: 60, cancel_cutoff_minutes: 120, logo_path: null, cover_path: null,
  };

  const randevular: Randevu[] = [];
  const fiyat = (k: string, h: string[]) => h.reduce((t, x) => t + (fiyatlar.find((f) => f.barber_id === k && f.service_id === x)?.price ?? 0), 0);
  const ekle = (bas: number, k: string, h: string[], kisi: number | null, status: Durum, source: Randevu["source"]) =>
    randevular.push({
      id: kimlik(), barber_id: k, starts_at: new Date(bas).toISOString(), ends_at: new Date(bas + 1_800_000).toISOString(), status, source,
      price: fiyat(k, h), customer_name: kisi === null ? null : ADLAR[kisi], customer_phone: kisi === null ? null : `+90500000${String(1000 + kisi).padStart(4, "0")}`,
      created_at: new Date(bas - 86_400_000).toISOString(), hizmetler: h.map((x) => hizmetler.find((y) => y.id === x)!.name),
    });
  // Sabit tohumlu üreteç: her açılışta aynı görünüm.
  let t = 7;
  const zar = (n: number) => {
    t = (t + 0x6d2b79f5) | 0;
    let x = Math.imul(t ^ (t >>> 15), 1 | t);
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
    return ((x ^ (x >>> 14)) >>> 0) % n;
  };
  const dilim = Math.floor(simdi / 1_800_000) * 1_800_000; // içinde bulunulan yarım saat
  for (let g = -62; g <= 6; g++) {
    const gun = gunEkle(bugun, g);
    if (isoGun(gun) === 7 && g !== 0) continue;
    const gb = Date.parse(gunBaslangici(gun, TZ));
    for (const k of ["k1", "k2"]) {
      for (let dk = 540; dk < 1260; dk += 30) {
        const bas = gb + dk * 60_000;
        if (g === 0 && Math.abs(bas - dilim) <= 3_600_000) continue; // şimdiki saatler aşağıda elle
        if (zar(100) > (g <= 0 ? 44 : 34 - g * 3)) continue;
        const z = zar(100);
        const gecti = bas + 1_800_000 <= simdi;
        const kapidan = gecti && z >= 88;
        ekle(bas, k, [["h1"], ["h3"], ["h1", "h4"], ["h2"], ["h3", "h5"]][zar(5)], kapidan ? null : zar(ADLAR.length),
          z < 5 ? "cancelled" : !gecti ? "confirmed" : z < 11 && !kapidan ? "no_show" : "completed", kapidan ? "walk_in" : z % 3 ? "online" : "phone");
      }
    }
  }
  // Açılışta geri sayım görünsün: biri koltukta, sıradaki bir sonraki yarım saatte.
  ekle(dilim, "k1", ["h3"], 0, "confirmed", "online");
  ekle(dilim + 1_800_000, "k1", ["h1"], 4, "confirmed", "online");
  ekle(dilim + 3_600_000, "k1", ["h3", "h5"], 7, "confirmed", "phone");
  ekle(dilim + 1_800_000, "k2", ["h2"], 9, "confirmed", "online");
  ekle(dilim - 3_600_000, "k2", ["h1"], 11, "confirmed", "online");

  const bul = (id: string) => randevular.find((r) => r.id === id) ?? hata("NOT_FOUND");
  const cakisan = (k: string, a: number, b: number, haric?: string) =>
    randevular.some((r) => r.id !== haric && r.barber_id === k && r.status !== "cancelled" && r.status !== "no_show" && Date.parse(r.starts_at) < b && Date.parse(r.ends_at) > a);
  const an = (gun: string, saat: string) => Date.parse(gunBaslangici(gun, TZ)) + dakika(saat) * 60_000;
  const bekle = () => new Promise<void>((c) => setTimeout(c, 120));
  const kopya = <T,>(x: T): T => JSON.parse(JSON.stringify(x)) as T;
  const hizmetDenetle = (k: string, h: string[]) => {
    if (!h.length) hata("SERVICE_REQUIRED");
    const m = cakismaHaritasi(cakismalar);
    if (h.some((x) => h.some((y) => m.get(x)?.has(y)))) hata("SERVICE_CONFLICT");
    if (h.some((x) => !fiyatlar.some((f) => f.barber_id === k && f.service_id === x))) hata("BARBER_NOT_OFFERING");
  };

  const ben: Ben = {
    kullaniciId: "demo", eposta: "demo", durum: "acik", rol, kuaforId: rol === "kuafor" ? "k2" : null, sifreDegismeli: false, kodGerekli: false, yonetici: false, yoneticiErisimi: false,
    uyelikBitis: rol === "sahip" ? gunEkle(bugun, 2) : null, silinmeTarihi: null, salon: { id: "demo", slug: "demo-salon", name: salon.name, timezone: TZ, setup: false },
  };

  return {
    demo: true,
    yonetim: null,
    async ben() { return acik ? { ...ben, salon: { ...ben.salon!, name: salon.name } } : null; },
    async giris() { acik = true; },
    async kodDogrula() {},
    async kayit() { return true; },
    async cikis() { acik = false; },
    async sifreDegistir() { await bekle(); },
    async hesabimiSil() { acik = false; },

    async randevular(_s, bas, son) { await bekle(); return kopya(randevular.filter((r) => (rol === "sahip" || r.barber_id === "k2") && r.starts_at >= bas && r.starts_at < son).sort((a, b) => (a.starts_at < b.starts_at ? -1 : 1))); },
    async randevuEkle(r) {
      hizmetDenetle(r.kuafor, r.hizmetler);
      if (r.ad.trim().length < 2) hata("INVALID_NAME");
      const bas = an(r.gun, r.saat);
      if (bas <= Date.now()) hata("PAST_TIME");
      if (cakisan(r.kuafor, bas, bas + 1_800_000)) hata("SLOT_TAKEN");
      ekle(bas, r.kuafor, r.hizmetler, 0, "confirmed", "phone");
      const y = randevular.at(-1)!;
      y.customer_name = r.ad.trim();
      const d = r.telefon.replace(/\D/g, "").slice(-10);
      y.customer_phone = d.length === 10 ? `+90${d}` : null;
      return y.id;
    },
    async kapidanGeldi(h, k, saat) {
      hizmetDenetle(k, h);
      let bas = saat ? an(bugun, saat) : Math.floor(Date.now() / 60_000) * 60_000;
      if (bas > Date.now()) bas -= 86_400_000;
      if (cakisan(k, bas, bas + 1_800_000)) hata("WALK_IN_BUSY");
      ekle(bas, k, h, null, "completed", "walk_in");
    },
    async randevuTasi(id, k, gun, saat) {
      const r = bul(id), bas = an(gun, saat);
      if (bas <= Date.now()) hata("PAST_TIME");
      if (cakisan(k, bas, bas + 1_800_000, id)) hata("SLOT_TAKEN");
      Object.assign(r, { barber_id: k, starts_at: new Date(bas).toISOString(), ends_at: new Date(bas + 1_800_000).toISOString() });
    },
    async randevuIptal(id) { bul(id).status = "cancelled"; },
    async gelmeIsaretle(id, geldi) { bul(id).status = geldi ? "completed" : "no_show"; },

    async kuaforler() { return kopya(kuaforler); },
    async kuaforKaydet(_s, k) {
      if (k.name.trim().length < 2) hata("INVALID_NAME");
      const v = kuaforler.find((x) => x.id === k.id);
      if (v) { Object.assign(v, { name: k.name.trim(), title: k.title }); return v.id; }
      const id = kimlik();
      kuaforler.push({ id, name: k.name.trim(), title: k.title, active: true, sort_order: 9, photo_path: null });
      return id;
    },
    async kuaforAktiflik(_s, k, aktif) {
      if (!aktif && randevular.some((r) => r.barber_id === k.id && r.status === "confirmed" && Date.parse(r.starts_at) > Date.now())) hata("BARBER_HAS_APPOINTMENTS");
      kuaforler.find((x) => x.id === k.id)!.active = aktif;
      if (!aktif) delete hesaplar[k.id];
    },
    async kuaforFoto(_s, k, d) { kuaforler.find((x) => x.id === k.id)!.photo_path = d?.uri ?? null; },
    async hesaplar() { return { ...hesaplar }; },
    async hesapAc(k, e) { hesaplar[k] = e; },
    async hesapKapat(k) { delete hesaplar[k]; },

    async hizmetVerisi() {
      return kopya({ hizmetler, cakismalar, fiyatlar, kategoriler: [{ id: 6, name: "Paket" }, { id: 1, name: "Saç" }, { id: 2, name: "Sakal" }, { id: 3, name: "Bakım" }, { id: 4, name: "Ağda" }, { id: 5, name: "Masaj" }] });
    },
    async hizmetKaydet(_s, h) {
      const ad = h.name.trim();
      if (ad.length < 2) hata("INVALID_INPUT");
      if (hizmetler.some((x) => x.id !== h.id && x.name.toLocaleLowerCase("tr") === ad.toLocaleLowerCase("tr"))) hata("SERVICE_EXISTS");
      const v = hizmetler.find((x) => x.id === h.id);
      if (v) { Object.assign(v, { name: ad, category_id: h.category_id }); return v.id; }
      const id = kimlik();
      cakismalar.push(...varsayilanCakisanlar(ad, hizmetler).map((o) => ({ service_a: id, service_b: o })));
      hizmetler.push({ id, name: ad, category_id: h.category_id, active: true, sort_order: 9 });
      return id;
    },
    async hizmetAktiflik(id, aktif) { hizmetler.find((x) => x.id === id)!.active = aktif; },
    async cakismaKaydet(id, d) { cakismalar = [...cakismalar.filter((c) => c.service_a !== id && c.service_b !== id), ...d.map((o) => ({ service_a: id, service_b: o }))]; },
    async fiyatKaydet(_s, k, h, p) {
      fiyatlar = fiyatlar.filter((f) => f.barber_id !== k || f.service_id !== h);
      if (p !== null) fiyatlar.push({ barber_id: k, service_id: h, price: p });
    },

    async saatVerisi(ids, gunden) {
      return kopya({ haftalik: haftalik.filter((x) => ids.includes(x.barber_id)), ekler: ekler.filter((x) => ids.includes(x.barber_id) && x.day >= gunden), izinler: izinler.filter((x) => ids.includes(x.barber_id)) });
    },
    async haftalikKaydet(k, a) { haftalik = [...haftalik.filter((x) => x.barber_id !== k), ...a.map((x) => ({ barber_id: k, weekday: x.weekday, start_time: x.start, end_time: x.end }))]; },
    async izinEkle(ids, a, b) { izinler.push(...ids.map((id) => ({ id: kimlik(), barber_id: id, period: `[${a},${b})` }))); },
    async izinSil(id) { izinler = izinler.filter((x) => x.id !== id); },
    async ekSaatEkle(k, day, start_time, end_time) { ekler.push({ id: kimlik(), barber_id: k, day, start_time, end_time }); },
    async ekSaatSil(id) { ekler = ekler.filter((x) => x.id !== id); },

    async salonBilgisi() { return { ...salon }; },
    async salonKaydet(_s, b) { Object.assign(salon, b); },
    async konumKaydet(_s, k) { Object.assign(salon, k); },
    async salonFotolari() { return [...fotolar]; },
    async salonFotoEkle(_s, d) { if (fotolar.length >= 8) hata("PHOTO_LIMIT"); fotolar.push({ id: kimlik(), path: d.uri }); },
    async salonFotoSil(_s, f) { fotolar = fotolar.filter((x) => x.id !== f.id); },
    async salonFotoSirala(_s, l) { fotolar.sort((a, b) => l.indexOf(a.id) - l.indexOf(b.id)); },
    async salonGorsel(_s, tur, d) { salon[tur === "logo" ? "logo_path" : "cover_path"] = d?.uri ?? null; },
    fotoAdresi: (_k, yol) => yol,

    async uyelik() { return { bitis: ben.uyelikBitis ?? bugun, kapali: false, hazirlik: false, yayinIstendi: false, deneme: true, apple: false }; },
    async uyelikIsle() { return ben.uyelikBitis ?? bugun; },
    async yayinIste() {},

    async silmeOnizle() {
      return randevular.filter((r) => r.status === "confirmed" && Date.parse(r.starts_at) > Date.now())
        .map((r) => ({ id: r.id, starts_at: r.starts_at, customer_name: r.customer_name ?? "", customer_phone: r.customer_phone ?? "", barber_name: null }));
    },
    async silmeIste() { acik = false; },
    async silmeIptal() {},
    async cihazKaydet() {},
    async canliBildir() {},
    async cihazSil() {},
  };
}
