import { useState } from "react";
import { Linking } from "react-native";
import { useOturum } from "@/oturum";
import { DENEME_GUN } from "@/site";
import { SITE } from "@/veri/supabase";
import { Dogrulama } from "./dogrulama";
import { Dugme, Ekran, Girdi, Kart, Onay, Uyari, Yazi, bilgiVer, hataMesaji, titre } from "./ui";

// Salon sahibi hesabı. Kuaförün hesabını salon sahibi açar.
export function Kayit(p: { geri: () => void }) {
  const { kaynak, yenile } = useOturum();
  const [k, setK] = useState({ ad: "", salon: "", sehir: "", telefon: "", eposta: "", sifre: "" });
  const [okudum, setOkudum] = useState(false);
  const [goster, setGoster] = useState(false);
  const [dogrula, setDogrula] = useState(false);
  const [bekliyor, setBekliyor] = useState(false);
  const [hata, setHata] = useState("");
  const yaz = (alan: keyof typeof k) => (v: string) => setK((o) => ({ ...o, [alan]: v }));

  const basla = () => {
    const eksik =
      [k.ad, k.salon, k.sehir].some((x) => x.trim().length < 2) ? "Adını, salonunun adını ve şehrini yaz."
      : !/^\+?[0-9 ()-]{10,20}$/.test(k.telefon.trim()) ? "Salon telefonunu 0532 123 45 67 gibi yaz."
      : !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(k.eposta.trim()) ? "Geçerli bir e-posta adresi yaz."
      : k.sifre.length < 8 ? "Şifre en az 8 karakter olmalı."
      : !okudum ? "Devam etmek için aydınlatma metnini okuduğunu işaretle."
      : "";
    setHata(eksik);
    if (!eksik) setDogrula(true);
  };
  const ac = async (jeton: string) => {
    setDogrula(false);
    setBekliyor(true);
    try {
      const girdi = await kaynak.kayit({ ...k, okudum }, jeton);
      titre("iyi");
      if (girdi) return void (await yenile());
      bilgiVer("Hesabın açıldı", "E-posta adresin ve şifrenle giriş yapabilirsin.");
      p.geri();
    } catch (e) {
      titre("hata");
      setHata(hataMesaji(e));
    } finally {
      setBekliyor(false);
    }
  };
  return (
    <Ekran ustBosluk>
      <Yazi boy="baslik" kalin baslik>Salon hesabı aç</Yazi>
      <Yazi renk="soluk">{`Salonunu hazırla, biz doğrulayıp yayına alalım. İlk ${DENEME_GUN} gün ücretsiz, kart bilgisi istenmez.`}</Yazi>
      <Kart>
        <Girdi ad="Adın soyadın" value={k.ad} onChangeText={yaz("ad")} maxLength={100} textContentType="name" autoComplete="name" />
        <Girdi ad="Salonunun adı" value={k.salon} onChangeText={yaz("salon")} maxLength={100} textContentType="organizationName" />
        <Girdi ad="Şehir" value={k.sehir} onChangeText={yaz("sehir")} maxLength={60} textContentType="addressCity" />
        <Girdi ad="Salon telefonu" value={k.telefon} onChangeText={yaz("telefon")} maxLength={20} keyboardType="phone-pad" textContentType="telephoneNumber" autoComplete="tel" aciklama="Salonunu doğrulamak için bu numarayı arayabiliriz. Yayına girince salon sayfanda görünür." />
      </Kart>
      <Kart>
        <Girdi ad="E-posta" value={k.eposta} onChangeText={yaz("eposta")} maxLength={254} autoCapitalize="none" autoCorrect={false} keyboardType="email-address" textContentType="username" autoComplete="email" />
        <Girdi ad="Şifre" value={k.sifre} onChangeText={yaz("sifre")} maxLength={72} secureTextEntry={!goster} textContentType="newPassword" autoComplete="new-password" aciklama="En az 8 karakter" />
        <Dugme ad={goster ? "Şifreyi gizle" : "Şifreyi göster"} tur="sade" kucuk bas={() => setGoster(!goster)} stil={{ alignSelf: "flex-start" }} />
      </Kart>
      <Onay metin="Salon sahibi aydınlatma metnini okudum." acik={okudum} degis={setOkudum} />
      <Dugme ad="Aydınlatma metnini aç" tur="sade" kucuk bas={() => void Linking.openURL(`${SITE}/aydinlatma/salon`)} />
      {hata ? <Uyari tur="hata" metin={hata} /> : null}
      <Dugme ad="Hesabımı aç" bas={basla} bekliyor={bekliyor} />
      <Dugme ad="Zaten hesabım var" tur="sade" bas={p.geri} />
      <Dogrulama acik={dogrula} eylem="kayit" bitti={(j) => void ac(j)} vazgec={() => setDogrula(false)} hata={() => { setDogrula(false); setHata("Güvenlik doğrulaması yüklenemedi. İnternet bağlantını kontrol edip tekrar dene."); }} />
    </Ekran>
  );
}
