import { useLocalSearchParams, useRouter } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import { DurumRozeti, KuaforSecimi, SaatSecici, musteriAdi, saatUyarisi } from "@/bilesen/randevu";
import { Bolum, Bos, Dugme, Ekran, Kart, Satir, Sorgu, Yan, Yazi, sor, useSimdi } from "@/bilesen/ui";
import { isaretlenebilir, kalanSure } from "@/lib/hesap";
import { degisimMetni, hatirlatmaMetni, iptalMetni } from "@/lib/mesaj";
import { tasimaAyarla } from "@/lib/tasima";
import { ara, mesajYaz } from "@/lib/ulas";
import { usePanel } from "@/oturum";
import { dakika, fiyatEtiketi, gunAnahtari, gunBaslangici, gunEtiketi, saatEtiketi, telefonGoster } from "@/site";
import { useBenimKuaforler, useEylem, useGecmis, useKuaforler, useRandevular, useSaatler } from "@/veri/kancalar";

const KAYNAK = { online: "İnternetten alındı", phone: "Salon ekledi", walk_in: "Kapıdan geldi" };

export default function RandevuDetay() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { kaynak, salon } = usePanel();
  const router = useRouter();
  const yakin = useRandevular();
  const yerel = yakin.data?.find((x) => x.id === id);
  const gecmis = useGecmis();
  const r = yerel ?? gecmis.data?.find((x) => x.id === id);
  const kuaforler = useKuaforler();
  const { liste } = useBenimKuaforler();
  const s = useSaatler();
  const simdi = useSimdi(1000);
  const [tasi, setTasi] = useState(false);
  const [kuafor, setKuafor] = useState<string | null>(null);
  const [gun, setGun] = useState<string | null>(null);
  const [saat, setSaat] = useState<string | null>(null);
  const tz = salon.timezone;

  // Soru pencere kapanmadan sorulur: iOS kapanan pencerenin üstünde uyarı göstermeyebilir.
  const sorVeKapat = async (baslik: string, soru: string, metni: () => string) => {
    const tel = r?.customer_phone;
    const evet = tel ? await sor(baslik, soru, "Mesajı aç") : false;
    router.back();
    if (tel && evet) mesajYaz(tel, metni());
  };
  const isle = useEylem((geldi: boolean) => kaynak.gelmeIsaretle(id, geldi), { tazele: ["randevular"] });
  const iptal = useEylem(() => kaynak.randevuIptal(id), {
    tazele: ["randevular"],
    bitince: () => void sorVeKapat("Randevu iptal edildi", "Müşteriye otomatik bildirim gitmez. Hazır mesajla haber vermek ister misin?", () => iptalMetni(r!.customer_name, r!.starts_at, tz, salon.name, Date.now())),
  });
  const degistir = useEylem((h: { k: string; g: string; s: string }) => kaynak.randevuTasi(id, h.k, h.g, h.s), {
    tazele: ["randevular"],
    bitince: (h) => {
      const iso = new Date(Date.parse(gunBaslangici(h.g, tz)) + dakika(h.s) * 60_000).toISOString();
      void sorVeKapat("Randevu taşındı", "Müşteriye yeni saati hazır mesajla yazmak ister misin?", () => degisimMetni(r!.customer_name, iso, tz, salon.name, Date.now()));
    },
  });

  if (!r) {
    return <Ekran><Sorgu s={gecmis}><Bos simge="help-circle-outline" ad="Randevu bulunamadı" alt="İptal edilmiş, silinmiş ya da artık sana ait olmayabilir." /></Sorgu></Ekran>;
  }
  const g = gunEtiketi(gunAnahtari(new Date(r.starts_at), tz));
  const i = isaretlenebilir(r, simdi);
  const ileri = r.status === "confirmed" && Date.parse(r.starts_at) > simdi;
  const suren = r.status === "confirmed" && !ileri && Date.parse(r.ends_at) > simdi;
  const seciliKuafor = kuafor ?? r.barber_id;
  const seciliGun = gun ?? gunAnahtari(new Date(r.starts_at), tz);

  const tasiOnayla = async () => {
    const uyari = s.data && saatUyarisi(s.data, seciliKuafor, seciliGun, dakika(saat!), tz);
    if (uyari && !(await sor("Yine de taşınsın mı?", uyari, "Yine de taşı"))) return;
    degistir.mutate({ k: seciliKuafor, g: seciliGun, s: saat! });
  };
  // Bitişten önce "geldi" yazılamadığı için bu işaret o zamana dek düzeltilemez: önce sorulur.
  const gelmedi = async () => {
    if (i.geldi || r.status === "completed" || (await sor("Gelmedi olarak işaretlensin mi?", `Saat boşa çıkar. ${saatEtiketi(r.ends_at, tz)} olmadan düzeltemezsin.`, "Gelmedi", true))) isle.mutate(false);
  };
  return (
    <Ekran>
      <Kart>
        <Yan stil={{ justifyContent: "space-between", alignItems: "flex-start" }}>
          <View style={{ flex: 1 }}>
            <Yazi boy="baslik" kalin baslik>{musteriAdi(r)}</Yazi>
            <Yazi renk="soluk">{`${g.tarih} ${g.gun} · ${saatEtiketi(r.starts_at, tz)}–${saatEtiketi(r.ends_at, tz)}`}</Yazi>
          </View>
          <DurumRozeti r={r} simdi={simdi} />
        </Yan>
        {ileri ? <Yazi kalin renk="vurgu">{`${kalanSure(Date.parse(r.starts_at) - simdi)} kaldı`}</Yazi> : suren ? <Yazi kalin renk="iyi">{`Bitmesine ${kalanSure(Date.parse(r.ends_at) - simdi)}`}</Yazi> : null}
        <Yazi>{r.hizmetler.join(", ") || "Hizmet bilgisi yok"}</Yazi>
        <Yazi boy="kucuk" renk="soluk">{[kuaforler.data?.find((k) => k.id === r.barber_id)?.name, r.price !== null ? fiyatEtiketi(r.price) : null, KAYNAK[r.source]].filter(Boolean).join(" · ")}</Yazi>
      </Kart>
      {r.customer_phone ? (
        <Kart bosluksuz>
          <Satir simge="call-outline" ad="Ara" deger={telefonGoster(r.customer_phone)} bas={() => ara(r.customer_phone!)} />
          {ileri ? <Satir simge="logo-whatsapp" ad="Randevuyu hatırlat" alt="Hazır mesajla açılır, sen gönderirsin" bas={() => mesajYaz(r.customer_phone!, hatirlatmaMetni(r.customer_name, r.starts_at, tz, salon.name, Date.now()))} /> : null}
          <Satir simge="person-outline" ad="Müşteri kartı" alt="Geçmiş gelişler ve harcama" son bas={() => router.push(`/musteri/${encodeURIComponent(r.customer_phone!)}`)} />
        </Kart>
      ) : null}
      {i.geldi || i.gelmedi ? (
        <Yan>
          {i.geldi ? <Dugme ad={r.status === "no_show" ? "Geldi olarak düzelt" : "Geldi"} tur="iyi" simge="checkmark" stil={{ flex: 1 }} bas={() => isle.mutate(true)} bekliyor={isle.isPending} /> : null}
          {i.gelmedi ? <Dugme ad={r.status === "completed" ? "Gelmedi olarak düzelt" : "Gelmedi"} tur="tehlike" simge="close" stil={{ flex: 1 }} bas={() => void gelmedi()} bekliyor={isle.isPending} /> : null}
        </Yan>
      ) : null}
      {ileri ? (
        tasi ? (
          <Kart>
            <Bolum ad="Yeni zaman" />
            {liste.length > 1 ? <KuaforSecimi veri={undefined} hizmetler={[]} secili={seciliKuafor} sec={(k) => { setKuafor(k); setSaat(null); }} /> : null}
            <SaatSecici kuafor={seciliKuafor} gun={seciliGun} saat={saat} haric={r.id} gunSec={(v) => { setGun(v); setSaat(null); }} saatSec={setSaat} />
            <Dugme ad={saat ? `${gunEtiketi(seciliGun).tarih} ${saat} saatine taşı` : "Bir saat seç"} pasif={!saat} bekliyor={degistir.isPending} bas={() => void tasiOnayla()} />
            <Dugme ad="Vazgeç" tur="sade" kucuk bas={() => setTasi(false)} />
          </Kart>
        ) : (
          <>
            <Yan>
              <Dugme ad="Saatini değiştir" tur="ikincil" simge="time-outline" stil={{ flex: 1 }} bas={() => setTasi(true)} />
              <Dugme ad="Takvimde taşı" tur="ikincil" simge="move-outline" stil={{ flex: 1 }} bas={() => { tasimaAyarla({ id: r.id, ad: musteriAdi(r) }); router.dismissTo("/takvim"); }} />
            </Yan>
            <Dugme ad="Randevuyu iptal et" tur="tehlike" simge="trash-outline" bekliyor={iptal.isPending} bas={() => void sor("Randevu iptal edilsin mi?", "Saat yeniden boşa çıkar. Müşteriye otomatik bildirim gitmez.", "İptal et", true).then((e) => e && iptal.mutate(undefined))} />
          </>
        )
      ) : null}
    </Ekran>
  );
}
