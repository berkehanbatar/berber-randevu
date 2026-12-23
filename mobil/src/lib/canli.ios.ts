import AsyncStorage from "@react-native-async-storage/async-storage";
import { addPushToStartTokenListener, type LiveActivity } from "expo-widgets";
import RandevuSayaci from "@/widgets/randevu-sayaci";
import SiradakiRandevu, { type WidgetVerisi } from "@/widgets/siradaki-randevu";
import { canliDurum } from "@/lib/hesap";
import type { CanliDurum, Randevu } from "@/veri/tipler";

// Canlı Etkinlik iki yerden yönetilir: uygulama açıkken buradan (anında), kapalıyken sunucudan
// (migration 58, her dakika). Kural aynıdır; uygulama gösterdiğini sunucuya bildirir ki sunucu
// aynı içeriği yeniden göndermesin.
export type CanliBildirici = (tur: "baslat" | "etkinlik" | "bitti", jeton: string | null, durum?: CanliDurum) => void;
export const canliVar = true;
const SON = "canli.son"; // en son gösterilen randevu: kullanıcı etkinliği kapattıysa aynı randevu için yeniden açılmaz
const dinlenen = new Set<string>();
let sonDurum: CanliDurum | undefined;
// "Şimdi göster" ile açılan randevu: süresi gelmemiş olsa da eşitleyici kapatmaz.
let istenen: string | null = null;
export const istenenCanli = () => istenen;

function jetonuDinle(e: LiveActivity<CanliDurum>, bildir: CanliBildirici) {
  if (dinlenen.has(e.getId())) return;
  dinlenen.add(e.getId());
  e.addPushTokenListener((o) => bildir("etkinlik", o.pushToken, sonDurum));
  void e.getPushToken().then((t) => t && bildir("etkinlik", t, sonDurum)).catch(() => {});
}

// Uygulama açılışında bir kez (arka planda açılsa da): uzaktan başlatma anahtarı ve sunucunun
// başlattığı etkinliklerin güncelleme anahtarı sunucuya iletilir.
export function canliDinle(bildir: CanliBildirici): () => void {
  const a = addPushToStartTokenListener((o) => bildir("baslat", o.activityPushToStartToken));
  try {
    for (const e of RandevuSayaci.getInstances()) jetonuDinle(e, bildir);
  } catch {
    // iOS 16.2 öncesi: Canlı Etkinlik yok, bildirimler yine çalışır.
  }
  return () => a.remove();
}

const eskime = (d: CanliDurum) => new Date((d.faz === "bekliyor" ? d.bas : d.bit) + 120_000);
let sira: Promise<void> = Promise.resolve();

// zorla: kullanıcı "şimdi göster" dedi; daha önce kapatmış olsa da açılır.
export function canliEsitle(durum: CanliDurum | null, bildir: CanliBildirici, zorla = false): Promise<void> {
  sira = sira.then(() => esitle(durum, bildir, zorla)).catch(() => {}); // Canlı Etkinlik kapalı olabilir: panel etkilenmez
  return sira;
}

async function esitle(durum: CanliDurum | null, bildir: CanliBildirici, zorla: boolean) {
  const [ilk, ...fazla] = RandevuSayaci.getInstances();
  for (const e of fazla) await e.end("immediate");
  if (!durum) {
    sonDurum = undefined;
    istenen = null;
    if (ilk) {
      await ilk.end("immediate");
      // Uygulama kapattı (süre ayarı değişti gibi), kişi değil: vakti gelince aynı randevu için açılabilsin.
      await AsyncStorage.removeItem(SON);
      bildir("bitti", null);
    }
    return;
  }
  const ayni = JSON.stringify(durum) === JSON.stringify(sonDurum);
  sonDurum = durum;
  if (zorla) istenen = durum.id;
  if (ilk) {
    jetonuDinle(ilk, bildir);
    if (!ayni) {
      await ilk.update(durum, eskime(durum));
      const t = await ilk.getPushToken();
      if (t) bildir("etkinlik", t, durum);
    }
  } else if (zorla || (await AsyncStorage.getItem(SON)) !== durum.id) {
    jetonuDinle(RandevuSayaci.start(durum, "kuaforpanel://", eskime(durum)), bildir);
  }
  await AsyncStorage.setItem(SON, durum.id);
}

// Widget zaman çizelgesi: her randevunun başlangıç ve bitişinde içerik kendiliğinden değişir.
export function widgetGuncelle(p: { randevular: Randevu[]; tz: string; kuaforAdi: (id: string) => string; kapsam: string[] } | null): void {
  const bos = (girisYok: boolean): WidgetVerisi => ({ bas: 0, bit: 0, hizmet: "", kuafor: "", kalan: 0, sonraki: 0, bos: true, girisYok });
  try {
    if (!p) return SiradakiRandevu.updateSnapshot(bos(true));
    const simdi = Date.now();
    const anlar = p.randevular
      .filter((r) => r.status === "confirmed" && Date.parse(r.ends_at) > simdi && Date.parse(r.starts_at) < simdi + 7 * 86_400_000)
      .flatMap((r) => [Date.parse(r.starts_at), Date.parse(r.ends_at)])
      .filter((t) => t > simdi);
    const gorunum = [simdi, ...new Set(anlar.sort((a, b) => a - b))].slice(0, 40).map((t) => {
      const d = canliDurum(p.randevular, t, p.tz, 7 * 1440, p.kuaforAdi, p.kapsam);
      return {
        date: new Date(t),
        props: d ? { bas: d.bas, bit: d.bit, hizmet: d.hizmet, kuafor: d.kuafor, kalan: d.kalan, sonraki: d.sonraki ?? 0, bos: false, girisYok: false } : bos(false),
      };
    });
    SiradakiRandevu.updateTimeline(gorunum);
  } catch {
    // Widget eklentisi yoksa (geliştirme) sessizce geç.
  }
}
