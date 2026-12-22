import { useQuery } from "@tanstack/react-query";
import { Image } from "expo-image";
import { useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import { Anahtar, Bolum, Bos, Dugme, Ekran, Girdi, Kart, Onay, Sorgu, Uyari, Yan, Yazi, bilgiVer, hataMesaji, sor } from "@/bilesen/ui";
import { fotoSec } from "@/lib/foto";
import { usePanel } from "@/oturum";
import { metin } from "@/site";
import { useEylem, useHizmetler, useKuaforler } from "@/veri/kancalar";
import type { Kuafor } from "@/veri/tipler";

export default function KuaforDetay() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const k = useKuaforler();
  const x = k.data?.find((y) => y.id === id);
  return <Ekran><Sorgu s={k}>{x ? <Duzenle key={x.id} k={x} /> : <Bos simge="person-outline" ad="Kuaför bulunamadı" />}</Sorgu></Ekran>;
}

function Duzenle({ k }: { k: Kuafor }) {
  const { kaynak, salon, ben } = usePanel();
  const m = metin.panel.berber;
  const [ad, setAd] = useState(k.name);
  const [unvan, setUnvan] = useState(k.title ?? "");
  const [onay, setOnay] = useState(false);
  const [eposta, setEposta] = useState("");
  const [sifre, setSifre] = useState("");
  const kaydet = useEylem(() => kaynak.kuaforKaydet(salon.id, { id: k.id, name: ad, title: unvan || null }), { tazele: ["kuaforler"], mesaj: "Kaydedildi." });
  const foto = useEylem(async (kaldir: boolean) => { const d = kaldir ? null : await fotoSec({ kare: true, enCok: 400, bayt: 200 * 1024 }); if (d || kaldir) await kaynak.kuaforFoto(salon.id, k, d); }, { tazele: ["kuaforler"] });
  const aktiflik = useEylem((v: boolean) => kaynak.kuaforAktiflik(salon.id, k, v), { tazele: ["kuaforler", "hesaplar"] });
  const h = useQuery({ queryKey: ["hesaplar", salon.id], queryFn: () => kaynak.hesaplar(), enabled: !ben.yoneticiErisimi });
  const ac = useEylem(() => kaynak.hesapAc(k.id, eposta.trim(), sifre), { tazele: ["hesaplar"], bitince: () => { bilgiVer("Hesap açıldı", "E-posta ve geçici şifreyi kuaföre ilet. İlk girişte kendi şifresini belirleyecek."); setEposta(""); setSifre(""); } });
  const kapat = useEylem(() => kaynak.hesapKapat(k.id), { tazele: ["hesaplar"] });
  const adres = kaynak.fotoAdresi("barber-photos", k.photo_path);
  const hesap = h.data?.[k.id];
  return (
    <>
      <Kart>
        <Girdi ad="Ad" value={ad} onChangeText={setAd} maxLength={60} autoCapitalize="words" />
        <Girdi ad="Unvan (isteğe bağlı)" value={unvan} onChangeText={setUnvan} maxLength={40} placeholder="Örn. Usta" />
        <Dugme ad="Kaydet" kucuk bekliyor={kaydet.isPending} pasif={ad.trim() === k.name && unvan.trim() === (k.title ?? "")} bas={() => kaydet.mutate(undefined)} />
      </Kart>
      {k.active ? (
        <>
          <Bolum ad="Hizmet fiyatları" />
          <Fiyatlar kuafor={k.id} />
          <Bolum ad="Fotoğraf" />
          <Kart>
            <Yan ara={14}>
              {adres ? <Image source={{ uri: adres }} style={{ width: 76, height: 76, borderRadius: 38 }} accessibilityLabel={`${k.name} fotoğrafı`} /> : null}
              <Yazi boy="kucuk" renk="soluk" stil={{ flex: 1 }}>İsteğe bağlı. Salon sayfasında herkese görünür; kare kırpılır, konum bilgisi silinir.</Yazi>
            </Yan>
            <Onay metin={m.fotoOnay} acik={onay} degis={setOnay} />
            <Yan>
              <Dugme ad={adres ? "Değiştir" : "Fotoğraf seç"} tur="ikincil" kucuk stil={{ flex: 1 }} pasif={!onay} bekliyor={foto.isPending} bas={() => foto.mutate(false)} />
              {adres ? <Dugme ad="Kaldır" tur="tehlike" kucuk stil={{ flex: 1 }} pasif={foto.isPending} bas={() => foto.mutate(true)} /> : null}
            </Yan>
          </Kart>
          {ben.yoneticiErisimi ? null : (
            <>
              <Bolum ad="Panel hesabı" />
              <Kart>
                {h.isError ? <Uyari tur="hata" metin={hataMesaji(h.error)} /> : hesap ? (
                  <>
                    <Yazi>{hesap}</Yazi>
                    <Yazi boy="kucuk" renk="soluk">Kuaför bu hesapla kendi randevularını ve saatlerini yönetir.</Yazi>
                    <Dugme ad="Hesabı kapat" tur="tehlike" kucuk bekliyor={kapat.isPending} bas={() => void sor("Hesap kapatılsın mı?", `${k.name} artık giriş yapamaz. Randevuları salonda kalır.`, "Kapat", true).then((e) => e && kapat.mutate(undefined))} />
                  </>
                ) : (
                  <>
                    <Yazi boy="kucuk" renk="soluk">Hesap açarsan kuaför yalnız kendi randevularını görür. Açmadan önce e-postasının saklanacağını kendisine söyle.</Yazi>
                    <Girdi ad="Kuaförün e-postası" value={eposta} onChangeText={setEposta} keyboardType="email-address" autoCapitalize="none" autoCorrect={false} textContentType="none" autoComplete="off" />
                    <Girdi ad="Geçici şifre" value={sifre} onChangeText={setSifre} autoCapitalize="none" autoCorrect={false} textContentType="none" autoComplete="off" aciklama="En az 8 karakter. İlk girişte değiştirmesi istenir." />
                    <Dugme ad="Hesap aç" kucuk pasif={!eposta.includes("@") || sifre.length < 8} bekliyor={ac.isPending} bas={() => ac.mutate(undefined)} />
                  </>
                )}
              </Kart>
            </>
          )}
        </>
      ) : null}
      <Bolum ad="Durum" />
      <Kart bosluksuz>
        <Anahtar son ad={k.active ? "Çalışıyor" : "Pasif"} alt="Pasif kuaför salon sayfasında görünmez. Fotoğrafı ve panel hesabı silinir, geçmiş randevuları kalır." acik={k.active} pasif={aktiflik.isPending}
          degis={(v) => void (v ? Promise.resolve(true) : sor("Pasife alınsın mı?", `${k.name} için fotoğraf ve panel hesabı silinir.`, "Pasife al", true)).then((e) => e && aktiflik.mutate(v))} />
      </Kart>
    </>
  );
}

function Fiyatlar({ kuafor }: { kuafor: string }) {
  const { kaynak, salon } = usePanel();
  const h = useHizmetler();
  const [taslak, setTaslak] = useState<Record<string, string>>({});
  const eski = (id: string) => { const f = h.data?.fiyatlar.find((x) => x.barber_id === kuafor && x.service_id === id); return f ? String(f.price).replace(".", ",") : ""; };
  const degisen = Object.entries(taslak).filter(([id, v]) => v.trim() !== eski(id));
  const kaydet = useEylem(async () => {
    for (const [, v] of degisen) if (v.trim() && !/^\d{1,7}([.,]\d{1,2})?$/.test(v.trim())) throw new Error("Fiyatı yalnız rakamla yaz (ör. 500).");
    for (const [id, v] of degisen) await kaynak.fiyatKaydet(salon.id, kuafor, id, v.trim() ? Number(v.trim().replace(",", ".")) : null);
  }, { tazele: ["hizmetler"], bitince: () => setTaslak({}), mesaj: "Fiyatlar kaydedildi." });
  return (
    <Kart>
      <Sorgu s={h}>
        <Yazi boy="kucuk" renk="soluk">Boş bırakılan hizmeti bu kuaför yapmıyor sayılır.</Yazi>
        {h.data?.hizmetler.filter((x) => x.active).map((x) => (
          <Yan key={x.id} stil={{ justifyContent: "space-between" }}>
            <Yazi stil={{ flex: 1 }}>{x.name}</Yazi>
            <View style={{ width: 120 }}><Girdi ad="₺" accessibilityLabel={`${x.name} fiyatı`} value={taslak[x.id] ?? eski(x.id)} onChangeText={(v) => setTaslak((t) => ({ ...t, [x.id]: v }))} keyboardType="decimal-pad" placeholder="—" maxLength={10} /></View>
          </Yan>
        ))}
        {h.data && !h.data.hizmetler.some((x) => x.active) ? <Yazi>Önce Hizmetler sayfasından hizmet ekle.</Yazi> : null}
        <Dugme ad="Fiyatları kaydet" pasif={!degisen.length} bekliyor={kaydet.isPending} bas={() => kaydet.mutate(undefined)} />
      </Sorgu>
    </Kart>
  );
}
