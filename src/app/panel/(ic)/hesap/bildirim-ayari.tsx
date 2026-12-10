"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { metin } from "@/lib/metinler";
import {
  bildirimAboneOl,
  bildirimBirak,
  bildirimDene,
  bildirimDurumu,
  type Abonelik,
} from "../../bildirim-actions";
import { AnaEkranAdimlari } from "./ana-ekran";
import { useYukleme } from "./yukleme";

// Bu cihazda randevu bildirimlerini aç/kapat. Abonelik tarayıcının push servisindedir; sunucuda
// yalnız adresi ve şifreleme anahtarları tutulur (açık rızayla).
const ACIK_ANAHTAR = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? "";

type Hal = "yukleniyor" | "desteklenmiyor" | "iphone" | "iosEski" | "engelli" | "kapali" | "eski" | "acik";

function anahtarBaytlari(b64: string): Uint8Array<ArrayBuffer> {
  const s = atob((b64 + "=".repeat((4 - (b64.length % 4)) % 4)).replace(/-/g, "+").replace(/_/g, "/"));
  const u = new Uint8Array(new ArrayBuffer(s.length));
  for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i);
  return u;
}

function abonelikVerisi(s: PushSubscription): Abonelik {
  const j = s.toJSON();
  return { endpoint: s.endpoint, p256dh: j.keys?.p256dh ?? "", auth: j.keys?.auth ?? "" };
}

async function kayit() {
  return navigator.serviceWorker.register("/sw.js", { scope: "/" });
}

// Bu cihazın bildirim durumu ve aç/kapat/dene işlemleri: Hesabım ayarı ve panel sorusu paylaşır.
export function useBildirim() {
  const m = metin.panel.bildirim;
  const [hal, setHal] = useState<Hal>("yukleniyor");
  const [mesaj, setMesaj] = useState<string | null>(null);
  const [bekliyor, setBekliyor] = useState(false);

  useEffect(() => {
    (async () => {
      const destek = ACIK_ANAHTAR && "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
      if (!destek) {
        // iPhone/iPad Safari push'u yalnız ana ekrana eklenmiş uygulamada açar (iOS 16.4+).
        // iPadOS kendini Mac gibi tanıtır: dokunmatik Mac yok, dokunma noktasıyla ayrılır.
        const ios = /iPad|iPhone|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
        const anaEkranda = (navigator as Navigator & { standalone?: boolean }).standalone === true || matchMedia("(display-mode: standalone)").matches;
        // Ana ekrandan açılmış ama push yok: iOS eski, adımları yeniden göstermek döngü olur.
        setHal(!ios ? "desteklenmiyor" : anaEkranda ? "iosEski" : "iphone");
        return;
      }
      if (Notification.permission === "denied") return setHal("engelli");
      const r = await navigator.serviceWorker.getRegistration("/");
      const s = await r?.pushManager.getSubscription();
      const durum = s ? await bildirimDurumu(s.endpoint) : "yok";
      setHal(durum === "guncel" ? "acik" : durum === "eski" ? "eski" : "kapali");
    })().catch(() => setHal("kapali"));
  }, []);

  // İzin penceresi yalnız kullanıcı dokunuşuyla açılır (iPhone şartı): bunu bir tıklamada çağır.
  async function ac(riza: boolean) {
    setBekliyor(true);
    setMesaj(null);
    try {
      const izin = await Notification.requestPermission();
      if (izin !== "granted") {
        setHal(izin === "denied" ? "engelli" : "kapali");
        return false;
      }
      const r = await kayit();
      await navigator.serviceWorker.ready;
      const s =
        (await r.pushManager.getSubscription()) ??
        (await r.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: anahtarBaytlari(ACIK_ANAHTAR) }));
      if (await bildirimAboneOl(abonelikVerisi(s), riza)) {
        setHal("acik");
        return true;
      }
      setMesaj(m.hata);
    } catch {
      setMesaj(m.hata);
    } finally {
      setBekliyor(false);
    }
    return false;
  }

  async function kapat() {
    setBekliyor(true);
    setMesaj(null);
    try {
      const s = await (await navigator.serviceWorker.getRegistration("/"))?.pushManager.getSubscription();
      if (s) {
        await bildirimBirak(s.endpoint);
        await s.unsubscribe();
      }
      setHal("kapali");
    } catch {
      setMesaj(m.hata);
    } finally {
      setBekliyor(false);
    }
  }

  async function dene() {
    setBekliyor(true);
    setMesaj(null);
    try {
      const s = await (await navigator.serviceWorker.getRegistration("/"))?.pushManager.getSubscription();
      setMesaj(s && (await bildirimDene(abonelikVerisi(s))) ? m.denendi : m.hata);
    } catch {
      setMesaj(m.hata);
    } finally {
      setBekliyor(false);
    }
  }

  return { hal, mesaj, bekliyor, ac, kapat, dene };
}

export function BildirimAyari() {
  const m = metin.panel.bildirim;
  const { hal, mesaj, bekliyor, ac, kapat, dene } = useBildirim();
  const [riza, setRiza] = useState(false);
  const { yuklenebilir, yukle } = useYukleme();

  if (hal === "yukleniyor") return null;
  return (
    <>
    <section className="mt-6 flex max-w-xl flex-col gap-3 rounded-xl border bg-card p-3 text-sm">
      <h2>{m.baslik}</h2>
      <p className="text-muted-foreground">{m.aciklama}</p>
      {hal === "desteklenmiyor" && <p>{m.desteklenmiyor}</p>}
      {hal === "iphone" && <AnaEkranAdimlari />}
      {hal === "iosEski" && <p>{m.iosEski}</p>}
      {hal === "engelli" && <p>{m.engelli}</p>}
      {(hal === "kapali" || hal === "eski") && (
        <>
          {hal === "eski" && <p role="status">{m.eskiRiza}</p>}
          <label className="flex min-h-11 items-start gap-2">
            <input type="checkbox" className="mt-1 size-4" checked={riza} onChange={(e) => setRiza(e.target.checked)} />
            <span>{m.riza}</span>
          </label>
          <div className="flex flex-wrap gap-2">
            <Button onClick={() => ac(riza)} disabled={!riza} bekliyor={bekliyor}>
              {hal === "eski" ? m.yenidenOnayla : m.ac}
            </Button>
            {hal === "eski" && (
              <Button variant="outline" onClick={kapat} bekliyor={bekliyor}>
                {m.kapat}
              </Button>
            )}
          </div>
        </>
      )}
      {hal === "acik" && (
        <>
          <p role="status">{m.acik}</p>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={dene} bekliyor={bekliyor}>
              {m.dene}
            </Button>
            <Button variant="outline" onClick={kapat} bekliyor={bekliyor}>
              {m.kapat}
            </Button>
          </div>
        </>
      )}
      {mesaj && <p role="status">{mesaj}</p>}
    </section>
    {yuklenebilir && (
      <section className="mt-4 flex max-w-xl flex-col gap-3 rounded-xl border bg-card p-3 text-sm">
        <h2>{m.yukle.baslik}</h2>
        <p className="text-muted-foreground">{m.yukle.aciklama}</p>
        <Button className="self-start" variant="outline" onClick={yukle}>
          {m.yukle.dugme}
        </Button>
      </section>
    )}
    </>
  );
}
