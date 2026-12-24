import { Suspense } from "react";
import { metin } from "@/lib/metinler";
import { AY_SECENEKLERI, UYELIK_EK_SURE_GUN, yoneticiOturumu } from "@/lib/panel";
import { fiyatEtiketi, gunEtiketi, tamTarih } from "@/lib/zaman";
import { girdiSinifi } from "@/lib/stiller";
import { cn } from "@/lib/utils";
import { PanelForm } from "../../panel-form";
import { OnayPenceresi } from "../../onay-penceresi";
import { GonderDugmesi } from "../../panel-form";
import { ikiAdimKapat } from "../../iki-adim-actions";
import { KodGirdisi } from "../../kod-girdisi";
import { IkiAdimKur } from "./iki-adim-kur";
import { erisimBaslat, numaraGecmisi, numaraYasakla, odemeKaydet, yasakKaldir, yayinKarar } from "./actions";

// Yalnız yönetici (profiles.role = 'admin'): salon üyelikleri ve elle ödeme kaydı (migration 27).
type Salon = {
  id: string; name: string; slug: string; city: string; active: boolean; lapsed: boolean;
  paid_until: string; last_payment_at: string | null;
};
type Odeme = { id: string; months: number; amount: number | null; note: string | null; period_from: string; period_to: string; created_at: string };

const TZ = "Europe/Istanbul";
const bugun = () => new Date().toLocaleDateString("sv-SE", { timeZone: TZ });
const gunFarki = (a: string, b: string) => Math.round((Date.parse(a) - Date.parse(b)) / 86_400_000);
const tarih = (gun: string) => {
  const { tarih } = gunEtiketi(gun);
  return `${tarih} ${gun.slice(0, 4)}`;
};

function durum(s: Salon): { ad: string; sinif: string } {
  const d = metin.yonetim.durum;
  if (s.lapsed) return { ad: d.kapandi, sinif: "text-destructive" };
  if (!s.active) return { ad: d.pasif, sinif: "text-muted-foreground" };
  if (gunFarki(s.paid_until, bugun()) < 0) return { ad: d.ekSure, sinif: "text-warning" };
  return { ad: d.acik, sinif: "text-success" };
}

async function Gecmis({ db, salonId }: { db: Awaited<ReturnType<typeof yoneticiOturumu>>["db"]; salonId: string }) {
  const m = metin.yonetim;
  const { data, error } = await db.rpc("admin_payments", { p_salon_id: salonId });
  if (error) throw new Error("admin_payments: " + error.message);
  const satirlar = (data ?? []) as Odeme[];
  if (!satirlar.length) return <p className="text-sm text-muted-foreground">{m.gecmisYok}</p>;
  return (
    <ul className="flex flex-col gap-1 text-sm">
      {satirlar.map((o) => (
        <li key={o.id} className="flex flex-wrap gap-x-2">
          <span>{tamTarih(o.created_at, TZ)}</span>
          <span>· {m.ayEtiketi(o.months)}</span>
          {o.amount !== null && <span>· {fiyatEtiketi(Number(o.amount))}</span>}
          <span className="text-muted-foreground">· {tarih(o.period_to)}</span>
          {o.note && <span className="text-muted-foreground">· {o.note}</span>}
        </li>
      ))}
    </ul>
  );
}

async function Liste() {
  const { db } = await yoneticiOturumu();
  const m = metin.yonetim;
  const { data, error } = await db.rpc("admin_salons");
  if (error) throw new Error("admin_salons: " + error.message);
  const salonlar = (data ?? []) as Salon[];
  if (!salonlar.length) return <p className="text-sm text-muted-foreground">{m.salonYok}</p>;
  return (
    <ul className="flex flex-col gap-4">
      {salonlar.map((s) => {
        const d = durum(s);
        const kalan = gunFarki(s.paid_until, bugun());
        return (
          <li key={s.id} className="flex flex-col gap-3 rounded-md border bg-card p-4">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <div className="flex min-w-0 flex-col">
                <span className="truncate font-semibold">{s.name}</span>
                <span className="text-sm text-muted-foreground">{s.city} · /{s.slug}</span>
              </div>
              <div className="flex flex-col items-end text-sm">
                <span className={cn("font-medium", d.sinif)}>{d.ad}</span>
                <span>
                  {m.bitis}: {tarih(s.paid_until)}
                  {!s.lapsed && kalan < 0 && kalan >= -UYELIK_EK_SURE_GUN && ` (+${UYELIK_EK_SURE_GUN + 1 + kalan})`}
                </span>
              </div>
            </div>
            <PanelForm action={odemeKaydet} sifirla className="flex flex-wrap items-end gap-2">
              <input type="hidden" name="salon_id" value={s.id} />
              <label className="flex flex-col gap-1 text-sm">
                {m.ay}
                <select name="ay" defaultValue="1" className={girdiSinifi}>
                  {AY_SECENEKLERI.map((n) => (
                    <option key={n} value={n}>
                      {m.ayEtiketi(n)}
                    </option>
                  ))}
                </select>
              </label>
              <label className="flex w-36 flex-col gap-1 text-sm">
                {m.tutar}
                <input name="tutar" inputMode="decimal" autoComplete="off" className={girdiSinifi} />
              </label>
              <label className="flex min-w-0 flex-1 basis-40 flex-col gap-1 text-sm">
                {m.not}
                <input name="not" maxLength={200} autoComplete="off" className={girdiSinifi} />
              </label>
              <OnayPenceresi
                etiket={m.kaydet}
                varyant="default"
                boyut="default"
                baslik={m.kaydet}
                metni={m.onay(s.name)}
                onayEtiketi={m.kaydet}
              />
            </PanelForm>
            <PanelForm action={erisimBaslat}>
              <input type="hidden" name="salon_id" value={s.id} />
              <GonderDugmesi>{m.erisim.ac}</GonderDugmesi>
            </PanelForm>
            <details className="text-sm">
              <summary className="cursor-pointer select-none text-muted-foreground">{m.gecmis}</summary>
              <div className="pt-2">
                <Suspense fallback={null}>
                  <Gecmis db={db} salonId={s.id} />
                </Suspense>
              </div>
            </details>
          </li>
        );
      })}
    </ul>
  );
}

type Bekleyen = { id: string; name: string; slug: string; city: string; phone: string | null; owner_name: string | null; review_requested_at: string };

// Uygulamadan açılan salonlar: yönetici doğrulayıp yayına alır (migration 59).
async function YayinBekleyenler() {
  const { db } = await yoneticiOturumu();
  const m = metin.yonetim.yayin;
  const { data, error } = await db.rpc("admin_yayin_bekleyen");
  if (error?.code === "PGRST202") return null; // migration 59 henüz uygulanmadı
  if (error) throw new Error("admin_yayin_bekleyen: " + error.message);
  const liste = (data ?? []) as Bekleyen[];
  return (
    <section className="flex flex-col gap-3 rounded-md border bg-card p-4 text-sm">
      <h2>{m.baslik}{liste.length ? ` (${liste.length})` : ""}</h2>
      <p className="text-muted-foreground">{m.aciklama}</p>
      {liste.length === 0 ? (
        <p className="text-muted-foreground">{m.yok}</p>
      ) : (
        <ul className="flex flex-col divide-y">
          {liste.map((s) => (
            <li key={s.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
              <div className="flex min-w-0 flex-col">
                <span className="font-medium">
                  {s.name} <span className="font-normal text-muted-foreground">/{s.slug}</span>
                </span>
                <span className="break-words text-muted-foreground">
                  {[s.owner_name, s.city, tamTarih(s.review_requested_at, TZ)].filter(Boolean).join(" · ")}
                </span>
                {s.phone && <a className="underline underline-offset-4" href={`tel:${s.phone.replace(/[^+0-9]/g, "")}`}>{s.phone}</a>}
              </div>
              <div className="flex gap-2">
                <PanelForm action={yayinKarar}>
                  <input type="hidden" name="salon_id" value={s.id} />
                  <input type="hidden" name="karar" value="onay" />
                  <OnayPenceresi etiket={m.onayla} varyant="default" metni={m.onayMetni(s.name)} onayEtiketi={m.onayla} />
                </PanelForm>
                <PanelForm action={yayinKarar}>
                  <input type="hidden" name="salon_id" value={s.id} />
                  <input type="hidden" name="karar" value="geri" />
                  <OnayPenceresi etiket={m.geri} metni={m.geriMetni(s.name)} onayEtiketi={m.geri} />
                </PanelForm>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

type PuanUyari = { salon_id: string; name: string; slug: string; n: number; ortalama: number; bes: number; kisa: number };

// Şüpheli puan örüntüsü (migration 48, denetim O2): yalnız uyarı, yaptırım yönetici kararı.
async function PuanUyarilari() {
  const { db } = await yoneticiOturumu();
  const m = metin.yonetim.puanUyari;
  const { data, error } = await db.rpc("admin_rating_alerts");
  if (error) throw new Error("admin_rating_alerts: " + error.message);
  const liste = (data ?? []) as PuanUyari[];
  return (
    <section className="flex flex-col gap-3 rounded-md border bg-card p-4 text-sm">
      <h2>{m.baslik}</h2>
      <p className="text-muted-foreground">{m.aciklama}</p>
      {liste.length === 0 ? (
        <p className="text-muted-foreground">{m.yok}</p>
      ) : (
        <ul className="flex flex-col divide-y">
          {liste.map((u) => (
            <li key={u.salon_id} className="flex flex-col py-2">
              <span className="font-medium">
                {u.name} <span className="font-normal text-muted-foreground">/{u.slug}</span>
              </span>
              <span className="tabular-nums text-muted-foreground">
                {m.satir(u.n, Number(u.ortalama).toFixed(2), u.bes, u.kisa)}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

type Yasak = { id: string; last2: string; reason: string; created_at: string; expires_at: string };

// Kural ihlali yapan müşterilerin numaraları (migration 41). Numara gösterilmez, yalnız son 2 hanesi.
async function Yasaklar() {
  const { db } = await yoneticiOturumu();
  const m = metin.yonetim.yasak;
  const { data, error } = await db.rpc("admin_blocked_phones");
  if (error) throw new Error("admin_blocked_phones: " + error.message);
  const liste = (data ?? []) as Yasak[];
  return (
    <section className="flex flex-col gap-3 rounded-md border bg-card p-4 text-sm">
      <h2>{m.baslik}</h2>
      <p className="text-muted-foreground">{m.aciklama}</p>
      <details className="rounded-md border p-3">
        <summary className="cursor-pointer">{m.gecmis}</summary>
        <p className="pt-2 text-muted-foreground">{m.gecmisAciklama}</p>
        <PanelForm action={numaraGecmisi} className="flex flex-col gap-2 pt-2 [&_[role=status]]:whitespace-pre-line">
          <label className="flex flex-col gap-1">
            {m.telefon}
            <input name="telefon" type="tel" inputMode="tel" required maxLength={40} autoComplete="off" className={girdiSinifi} />
          </label>
          <GonderDugmesi>{m.gecmis}</GonderDugmesi>
        </PanelForm>
      </details>
      <PanelForm action={numaraYasakla} sifirla className="flex flex-col gap-2">
        <label className="flex flex-col gap-1">
          {m.telefon}
          <input name="telefon" type="tel" inputMode="tel" required maxLength={40} autoComplete="off" className={girdiSinifi} />
        </label>
        <label className="flex flex-col gap-1">
          {m.gerekce}
          <input name="gerekce" required minLength={10} maxLength={300} autoComplete="off" placeholder={m.gerekceIpucu} className={girdiSinifi} />
        </label>
        <OnayPenceresi etiket={m.ekle} varyant="destructive-outline" boyut="default" baslik={m.ekle} metni={m.onay} onayEtiketi={m.ekle} />
      </PanelForm>
      {liste.length === 0 ? (
        <p className="text-muted-foreground">{m.yok}</p>
      ) : (
        <ul className="flex flex-col divide-y">
          {liste.map((y) => (
            <li key={y.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
              <div className="flex min-w-0 flex-col">
                <span className="font-medium tabular-nums">{m.satir(y.last2, tamTarih(y.expires_at, TZ))}</span>
                <span className="break-words text-muted-foreground">{y.reason}</span>
              </div>
              <PanelForm action={yasakKaldir} mesajGizle>
                <input type="hidden" name="id" value={y.id} />
                <OnayPenceresi etiket={m.kaldir} metni={m.kaldirOnay(y.last2)} onayEtiketi={m.kaldir} />
              </PanelForm>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

// Yöneticinin kendi 2 adımlı doğrulaması (migration 63)
async function IkiAdim() {
  const { db } = await yoneticiOturumu();
  const { data } = await db.auth.getUser();
  const acik = data.user?.factors?.some((f) => f.status === "verified") === true;
  const m = metin.yonetim.ikiAdim;
  return (
    <section className="flex flex-col gap-3 rounded-md border bg-card p-4 text-sm">
      <h2>{m.baslik}</h2>
      <p className="text-muted-foreground">{acik ? m.acik : m.kapali}</p>
      {acik ? (
        <details className="rounded-md border p-3">
          <summary className="cursor-pointer">{m.kapat}</summary>
          <p className="pt-2 text-muted-foreground">{m.kapatAciklama}</p>
          <PanelForm action={ikiAdimKapat} className="flex flex-col gap-2 pt-2">
            <KodGirdisi />
            <GonderDugmesi variant="destructive-outline">{m.kapat}</GonderDugmesi>
          </PanelForm>
        </details>
      ) : (
        <>
          <p className="text-warning">{m.uygulamaUyari}</p>
          <IkiAdimKur />
        </>
      )}
    </section>
  );
}

export default function YonetimSayfasi() {
  const m = metin.yonetim;
  return (
    <>
      <header className="flex flex-col gap-1">
        <h1>{m.baslik}</h1>
        <p className="text-sm text-muted-foreground">{m.aciklama}</p>
      </header>
      <Suspense fallback={null}>
        <YayinBekleyenler />
      </Suspense>
      <Suspense fallback={null}>
        <Liste />
      </Suspense>
      <Suspense fallback={null}>
        <PuanUyarilari />
      </Suspense>
      <Suspense fallback={null}>
        <Yasaklar />
      </Suspense>
      <Suspense fallback={null}>
        <IkiAdim />
      </Suspense>
    </>
  );
}
