import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { useOturum } from "@/oturum";
import { gunAnahtari, gunEtiketi, saatEtiketi, telefonGoster } from "@/site";
import { useEylem } from "@/veri/kancalar";
import type { ErisimKaydi, YonetimSalonu } from "@/veri/tipler";
import { SeritAlani } from "./serit";
import { SifreFormu } from "./sifre-formu";
import { Bos, Bolum, Dugme, Ekran, Girdi, Kart, Rozet, Satir, Secenekler, Sorgu, Yan, Yazi, bilgiVer, hataMesaji, sor, titre } from "./ui";

const TZ = "Europe/Istanbul";
const EN_COK = 100;
export const uzunGun = (gun: string) => `${gunEtiketi(gun).tarih} ${gun.slice(0, 4)}`;
const an = (iso: string) => `${gunEtiketi(gunAnahtari(new Date(iso), TZ)).tarih} ${saatEtiketi(iso, TZ)}`;

type Durum = { ad: string; tur: "iyi" | "uyari" | "hata" | "notr" };
export function salonDurumu(s: YonetimSalonu): Durum {
  if (s.delete_after) return { ad: "Silinecek", tur: "hata" };
  if (s.lapsed) return { ad: "Süresi doldu", tur: "hata" };
  if (s.setup) return s.review_requested_at ? { ad: "Onay bekliyor", tur: "uyari" } : { ad: "Hazırlıkta", tur: "notr" };
  return s.active ? { ad: "Yayında", tur: "iyi" } : { ad: "Pasif", tur: "notr" };
}
const duz = (x: string) => x.toLocaleLowerCase("tr-TR");
export function salonAra(liste: YonetimSalonu[], aranan: string): YonetimSalonu[] {
  const a = duz(aranan.trim());
  if (!a) return liste;
  const rakam = a.replace(/\D/g, "").replace(/^0/, "");
  return liste.filter((s) => duz([s.name, s.city, s.owner_name, s.slug].filter(Boolean).join(" ")).includes(a) || (rakam.length >= 4 && (s.phone ?? "").replace(/\D/g, "").includes(rakam)));
}

type Bolme = "salonlar" | "kayitlar" | "hesap";
// Yöneticinin açılış ekranı: salon seçilmeden panel açılmaz.
export function Yonetim() {
  const [bolme, setBolme] = useState<Bolme>("salonlar");
  const { yenile, kaynak } = useOturum();
  const y = kaynak.yonetim!;
  const s = useQuery({ queryKey: ["yonetim", "salonlar"], queryFn: () => y.salonlar(), staleTime: 30_000 });
  const k = useQuery({ queryKey: ["yonetim", "kayitlar"], queryFn: () => y.kayitlar(), enabled: bolme === "kayitlar", staleTime: 0 });
  return (
    <>
      <Ekran ustBosluk yenile={() => Promise.all([yenile(), s.refetch(), bolme === "kayitlar" ? k.refetch() : null])}>
        <Yazi boy="baslik" kalin baslik>Yönetim</Yazi>
        <Secenekler secili={bolme} sec={setBolme} liste={[{ deger: "salonlar", ad: "Salonlar" }, { deger: "kayitlar", ad: "Kayıtlar" }, { deger: "hesap", ad: "Hesap" }]} />
        {bolme === "salonlar" ? <Sorgu s={s}><Salonlar liste={s.data ?? []} /></Sorgu> : null}
        {bolme === "kayitlar" ? <Sorgu s={k}><Kayitlar liste={k.data ?? []} /></Sorgu> : null}
        {bolme === "hesap" ? <Hesap /> : null}
      </Ekran>
      <SeritAlani />
    </>
  );
}

function Salonlar({ liste }: { liste: YonetimSalonu[] }) {
  const { kaynak, salonaGir } = useOturum();
  const [aranan, setAranan] = useState("");
  const [suz, setSuz] = useState<"hepsi" | "yayinda" | "degil">("hepsi");
  const [giriliyor, setGiriliyor] = useState<string | null>(null);
  const karar = useEylem((k: { id: string; onay: boolean }) => kaynak.yonetim!.yayinKarar(k.id, k.onay), { tazele: ["yonetim"], mesaj: "Kaydedildi." });
  const gir = async (s: YonetimSalonu) => {
    if (giriliyor) return;
    setGiriliyor(s.id);
    try {
      await salonaGir(s);
    } catch (e) {
      titre("hata");
      bilgiVer("Salon açılamadı", hataMesaji(e));
      setGiriliyor(null);
    }
  };
  const bekleyen = liste.filter((s) => s.setup && s.review_requested_at);
  const yayinda = liste.filter((s) => s.active).length;
  const bulunan = salonAra(liste.filter((s) => suz === "hepsi" || s.active === (suz === "yayinda")), aranan);
  return (
    <>
      {bekleyen.length ? <Bolum ad="Yayın onayı bekleyenler" /> : null}
      {bekleyen.map((s) => (
        <Kart key={s.id}>
          <Yazi kalin>{s.name}</Yazi>
          <Yazi boy="kucuk" renk="soluk">{[s.city, s.owner_name, s.phone ? telefonGoster(s.phone) : null, `İstek: ${an(s.review_requested_at!)}`].filter(Boolean).join(" · ")}</Yazi>
          <Yan>
            <Dugme ad="İncele" tur="ikincil" kucuk stil={{ flex: 1 }} bekliyor={giriliyor === s.id} bas={() => void gir(s)} />
            <Dugme ad="Geri çevir" tur="tehlike" kucuk stil={{ flex: 1 }} pasif={karar.isPending} bas={() => void sor("Geri çevrilsin mi?", `${s.name} yayına alınmaz. Sahibi eksiğini tamamlayıp yeniden isteyebilir.`, "Geri çevir", true).then((e) => e && karar.mutate({ id: s.id, onay: false }))} />
            <Dugme ad="Yayına al" tur="iyi" kucuk stil={{ flex: 1 }} pasif={karar.isPending} bas={() => void sor("Yayına alınsın mı?", `${s.name} sitede herkese görünür ve randevu almaya başlar.`, "Yayına al").then((e) => e && karar.mutate({ id: s.id, onay: true }))} />
          </Yan>
        </Kart>
      ))}
      <Girdi ad="Salon ara" value={aranan} onChangeText={setAranan} placeholder="Ad, şehir, sahip ya da telefon" autoCorrect={false} autoCapitalize="none" returnKeyType="search" clearButtonMode="while-editing" />
      <Secenekler secili={suz} sec={setSuz} liste={[{ deger: "hepsi", ad: `Hepsi ${liste.length}` }, { deger: "yayinda", ad: `Yayında ${yayinda}` }, { deger: "degil", ad: `Yayında değil ${liste.length - yayinda}` }]} />
      {bulunan.length ? (
        <Kart bosluksuz>
          {bulunan.slice(0, EN_COK).map((s, i, d) => {
            const durum = salonDurumu(s);
            return (
              <Satir
                key={s.id} son={i === d.length - 1} ad={s.mine ? `${s.name} (senin)` : s.name}
                alt={[[s.city, s.owner_name].filter(Boolean).join(" · "), `${s.barbers} kuaför · üyelik ${uzunGun(s.paid_until)}`].filter(Boolean).join("\n")}
                sag={<Rozet ad={giriliyor === s.id ? "Açılıyor" : durum.ad} tur={durum.tur} />} rozetAdi={durum.ad} bas={() => void gir(s)}
              />
            );
          })}
        </Kart>
      ) : <Bos simge="search-outline" ad="Salon bulunamadı" alt={aranan ? "Aramayı kısaltıp tekrar dene." : undefined} />}
      {bulunan.length > EN_COK ? <Yazi boy="kucuk" renk="soluk">{`İlk ${EN_COK} salon gösteriliyor. Aramayla daralt.`}</Yazi> : null}
    </>
  );
}

const TABLO: Record<string, string> = {
  appointments: "randevu", appointment_services: "randevu hizmeti", barbers: "kuaför", barber_services: "fiyat", services: "hizmet", service_conflicts: "hizmet kuralı", working_hours: "çalışma saati",
  hours_overrides: "ek saat", time_off: "izin", salons: "salon bilgisi", salon_photos: "fotoğraf", panel_hesabi: "kuaför hesabı",
};
const ISLEM: Record<string, string> = { insert: "eklendi", update: "değişti", delete: "silindi" };
export const degisiklikMetni = (k: ErisimKaydi["changes"]) =>
  k.length ? k.map((d) => `${d.n} ${TABLO[d.tbl] ?? d.tbl} ${ISLEM[d.op.toLowerCase()] ?? d.op}`).join(", ") : "Değişiklik yok";

function Kayitlar({ liste }: { liste: ErisimKaydi[] }) {
  return (
    <>
      <Yazi boy="kucuk" renk="soluk">Son 100 giriş. Yalnız sen görürsün; salon sahibine gösterilmez. 2 yıl sonra silinir.</Yazi>
      {liste.length ? (
        <Kart bosluksuz>
          {liste.map((k, i) => <Satir key={k.id} son={i === liste.length - 1} ad={k.salon} alt={`${an(k.started_at)}${k.ended_at ? ` – ${saatEtiketi(k.ended_at, TZ)}` : " – açık"}\n${degisiklikMetni(k.changes)}`} />)}
        </Kart>
      ) : <Bos simge="list-outline" ad="Kayıt yok" />}
    </>
  );
}

function Hesap() {
  const { ben, cikis } = useOturum();
  return (
    <>
      <Kart bosluksuz>
        <Satir ad="Hesap" deger={ben?.eposta} />
        <Satir ad="Yetki" deger="Platform yöneticisi" />
        <Satir ad="Uygulama kilidi" alt="Bu hesapta hep açık: açılışta ve 2 dakika arka planda kalınca sorulur." son />
      </Kart>
      <Bolum ad="Şifre değiştir" />
      <SifreFormu />
      <Dugme ad="Çıkış yap" tur="ikincil" simge="log-out-outline" bas={() => void sor("Çıkış yapılsın mı?", "Bu telefondaki bildirimler ve geri sayım da kapanır.", "Çıkış yap").then((e) => { if (e) void cikis(); })} />
    </>
  );
}
