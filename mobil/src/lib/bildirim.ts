import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Application from "expo-application";
import * as Crypto from "expo-crypto";
import * as Notifications from "expo-notifications";
import { Platform } from "react-native";
import { guvenliDepo } from "@/lib/guvenli-depo";
import { VARSAYILAN_AYAR, type BildirimAyari, type Randevu } from "@/veri/tipler";
import type { Kaynak } from "@/veri/kaynak";
import { MOBIL_RIZA_SURUMU, saatEtiketi } from "@/site";

// Bildirimler: cihaz adresi doğrudan Apple'dan alınır (Expo sunucusu kullanılmaz) ve yalnız
// kullanıcı açık rıza verince sunucuya kaydedilir.
const AYAR = "bildirim.ayar"; // { acik, ayar, riza }
const ANAHTAR = "cihaz.anahtar";
const ios = Platform.OS === "ios";

if (ios) {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }),
  });
}

export async function cihazAnahtari(): Promise<string> {
  const v = await guvenliDepo.getItem(ANAHTAR);
  if (v) return v;
  const y = Array.from(Crypto.getRandomBytes(32), (b) => b.toString(16).padStart(2, "0")).join("");
  await guvenliDepo.setItem(ANAHTAR, y);
  return y;
}

export type AyarKaydi = { acik: boolean; ayar: BildirimAyari };
// Rıza kişiye ve metin sürümüne bağlıdır, 12 ay geçerlidir (sunucudaki saklama süresiyle aynı).
// Biri tutmazsa bildirim kapalı sayılır ve rıza ekranı yeniden çıkar.
type Riza = { surum: string; kisi: string; an: number };
const rizaGecerli = (r: Riza | undefined, kisi: string) => r?.surum === MOBIL_RIZA_SURUMU && r.kisi === kisi && Date.now() - r.an < 365 * 86_400_000;
export async function ayarOku(kisi: string): Promise<AyarKaydi> {
  try {
    const j = JSON.parse((await AsyncStorage.getItem(AYAR)) ?? "null") as { acik: boolean; ayar: BildirimAyari; riza?: Riza } | null;
    if (j) return { acik: j.acik === true && rizaGecerli(j.riza, kisi), ayar: { ...VARSAYILAN_AYAR, ...j.ayar } };
  } catch {
    // bozuk kayıt: varsayılan
  }
  return { acik: false, ayar: VARSAYILAN_AYAR };
}
// yeniRiza: yalnız kullanıcı rıza ekranında onaylayınca true; ayar değişikliği rızayı yenilemez.
export async function ayarYaz(acik: boolean, ayar: BildirimAyari, kisi: string, yeniRiza = false): Promise<void> {
  const eski = JSON.parse((await AsyncStorage.getItem(AYAR)) ?? "null") as { riza?: Riza } | null;
  const riza = !acik ? undefined : yeniRiza ? { surum: MOBIL_RIZA_SURUMU, kisi, an: Date.now() } : eski?.riza;
  await AsyncStorage.setItem(AYAR, JSON.stringify({ acik, ayar, riza }));
}

export type AcmaSonucu = "tamam" | "izin-yok" | "desteksiz";
export async function izinIste(): Promise<AcmaSonucu> {
  if (!ios) return "desteksiz";
  let i = await Notifications.getPermissionsAsync();
  if (!i.granted && i.canAskAgain) i = await Notifications.requestPermissionsAsync({ ios: { allowAlert: true, allowSound: true, allowBadge: false } });
  return i.granted ? "tamam" : "izin-yok";
}

export async function cihaziKaydet(kaynak: Kaynak, salonId: string, ayar: BildirimAyari): Promise<void> {
  if (!ios || kaynak.demo) return;
  const { data } = await Notifications.getDevicePushTokenAsync();
  const ortam = (await Application.getIosPushNotificationServiceEnvironmentAsync()) === "development" ? "sandbox" : "production";
  await kaynak.cihazKaydet(salonId, await cihazAnahtari(), String(data).toLowerCase(), ortam, ayar);
}

export async function cihaziKapat(kaynak: Kaynak): Promise<void> {
  await Notifications.cancelAllScheduledNotificationsAsync().catch(() => {});
  if (ios && !kaynak.demo) await kaynak.cihazSil(await cihazAnahtari());
}

// Sunucuya ulaşılamadan çıkışta: cihaz adresi yerelde iptal edilir, Apple teslim etmez.
export const cihaziYereldeKapat = async () => { if (ios) await Notifications.unregisterForNotificationsAsync(); };

// Demo modunda sunucu yok: hatırlatmalar cihazda zamanlanır.
export async function demoHatirlat(randevular: Randevu[], dk: number, tz: string): Promise<void> {
  if (!ios) return;
  await Notifications.cancelAllScheduledNotificationsAsync();
  if (!dk) return;
  const simdi = Date.now();
  for (const r of randevular.filter((x) => x.status === "confirmed" && Date.parse(x.starts_at) - dk * 60_000 > simdi).slice(0, 10)) {
    await Notifications.scheduleNotificationAsync({
      content: { title: `${dk} dakika kaldı`, body: `${saatEtiketi(r.starts_at, tz)} · ${r.hizmetler.join(", ")}`, sound: "default", data: { randevu: r.id } },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: new Date(Date.parse(r.starts_at) - dk * 60_000) },
    });
  }
}

// Bildirime dokununca ilgili randevu açılır. ac false dönerse (kilitli, salon açık değil) dokunuş
// saklanır; panel açılınca yeniden denenir.
export function dokunmaDinle(ac: (randevuId: string) => boolean): () => void {
  if (!ios) return () => {};
  const isle = (y: Notifications.NotificationResponse | null) => {
    const d = y?.notification.request.content.data as { randevu?: unknown } | undefined;
    const t = y?.notification.request.trigger as { payload?: { randevu?: unknown } } | null;
    const id = d?.randevu ?? t?.payload?.randevu;
    if (typeof id === "string" && /^[\w-]{1,64}$/.test(id) && ac(id)) Notifications.clearLastNotificationResponse();
  };
  isle(Notifications.getLastNotificationResponse());
  const a = Notifications.addNotificationResponseReceivedListener(isle);
  return () => a.remove();
}
