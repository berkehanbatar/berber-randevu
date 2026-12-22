// App Store aylık üyeliği (StoreKit 2). Uygulama üyeliği kendisi açmaz: Apple'ın imzaladığı makbuz
// sunucuya gider, orada doğrulanıp salonun süresine eklenir. Sunucu onaylamadan işlem Apple'a
// "tamam" denmez; bağlantı koparsa Apple aynı işlemi sonraki açılışta yeniden verir.
import {
  ErrorCode, deepLinkToSubscriptions, fetchProducts, finishTransaction, getAvailablePurchases, initConnection, purchaseErrorListener,
  purchaseUpdatedListener, requestPurchase, restorePurchases, type Purchase,
} from "expo-iap";
import { UYELIK_URUNU } from "@/site";
import type { SatinAlmaHatasi } from "./satin-al";

export type { SatinAlmaHatasi };
export const satinAlmaVar = true;

let baglanti: Promise<unknown> | null = null;
const baglan = () =>
  (baglanti ??= initConnection().catch((e: unknown) => {
    baglanti = null; // sonraki denemede yeniden bağlan
    throw e;
  }));

// Fiyat hep App Store'dan okunur (ülke ve para birimi kişiye göre değişebilir).
export async function uyelikFiyati(): Promise<string | null> {
  await baglan();
  const u = (await fetchProducts({ skus: [UYELIK_URUNU], type: "subs" })) as { id: string; displayPrice: string }[] | null;
  return u?.find((x) => x.id === UYELIK_URUNU)?.displayPrice ?? null;
}

// Sonuç satinAlmaDinle'ye gelir. appAccountToken: makbuz yalnız bu salonda kullanılabilir.
export async function satinAl(salonId: string): Promise<void> {
  await baglan();
  await requestPurchase({ request: { apple: { sku: UYELIK_URUNU, appAccountToken: salonId } }, type: "subs" });
}

async function tamamla(p: Purchase, isle: (makbuz: string) => Promise<void>): Promise<boolean> {
  if (p.productId !== UYELIK_URUNU || !p.purchaseToken || p.purchaseState !== "purchased") return false;
  await isle(p.purchaseToken);
  await finishTransaction({ purchase: p, isConsumable: false }).catch(() => {}); // sunucu saydı; tekrar gelirse yine bir kez sayılır
  return true;
}

export async function geriYukle(isle: (makbuz: string) => Promise<void>): Promise<number> {
  await baglan();
  await restorePurchases();
  let n = 0;
  for (const p of await getAvailablePurchases({ onlyIncludeActiveItemsIOS: true })) if (await tamamla(p, isle)) n++;
  return n;
}

export function satinAlmaDinle(isle: (makbuz: string) => Promise<void>, hata: (h: SatinAlmaHatasi) => void): () => void {
  const a = purchaseUpdatedListener((p) => {
    if (p.purchaseState === "pending") return hata("onay-bekliyor");
    void tamamla(p, isle).catch(() => {}); // isle hatayı kişiye kendisi gösterir
  });
  const b = purchaseErrorListener((e) =>
    hata(e.code === ErrorCode.UserCancelled ? "vazgecildi" : e.code === ErrorCode.DeferredPayment ? "onay-bekliyor" : "hata"),
  );
  void baglan().catch(() => {});
  return () => {
    a.remove();
    b.remove();
  };
}

export const aboneligiYonet = () => deepLinkToSubscriptions({});
