import { Image } from "expo-image";
import { useRef, useState, type ComponentRef } from "react";
import { Linking, View, TextInput } from "react-native";
import { useOturum } from "@/oturum";
import { ILETISIM_EPOSTA } from "@/site";
import { SITE } from "@/veri/supabase";
import { Dogrulama } from "./dogrulama";
import { Kayit } from "./kayit";
import { Dugme, Ekran, Girdi, Kart, Uyari, Yazi, hataMesaji, titre } from "./ui";

export function Giris() {
  const { kaynak, yenile, demoAc } = useOturum();
  const [eposta, setEposta] = useState("");
  const [sifre, setSifre] = useState("");
  const [goster, setGoster] = useState(false);
  const [dogrula, setDogrula] = useState(false);
  const [bekliyor, setBekliyor] = useState(false);
  const [hata, setHata] = useState("");
  const [kayit, setKayit] = useState(false);
  const sifreRef = useRef<ComponentRef<typeof TextInput>>(null);

  const basla = () => {
    setHata("");
    if (!eposta.trim() || !sifre) return setHata("E-posta (ya da kullanıcı adı) ve şifreni yaz.");
    setDogrula(true);
  };
  const gir = async (jeton: string) => {
    setDogrula(false);
    setBekliyor(true);
    try {
      await kaynak.giris(eposta.trim(), sifre, jeton);
      titre("iyi");
      await yenile();
    } catch (e) {
      titre("hata");
      setHata(hataMesaji(e));
    } finally {
      setBekliyor(false);
    }
  };
  if (kayit) return <Kayit geri={() => setKayit(false)} />;
  return (
    <Ekran ustBosluk>
      <View style={{ alignItems: "center", gap: 10, paddingVertical: 24 }}>
        <Image source={require("../../assets/icon.png")} style={{ width: 84, height: 84, borderRadius: 20 }} accessibilityLabel="Kuaför Paneli" />
        <Yazi boy="baslik" kalin baslik>Kuaför Paneli</Yazi>
        <Yazi renk="soluk" stil={{ textAlign: "center" }}>Salon sahipleri ve kuaförler için: takvim, sıradaki randevuya geri sayım ve müşterilerin cebinde.</Yazi>
      </View>
      <Kart>
        <Girdi ad="E-posta ya da kullanıcı adı" value={eposta} onChangeText={setEposta} autoCapitalize="none" autoCorrect={false} keyboardType="email-address" textContentType="username" autoComplete="username" returnKeyType="next" onSubmitEditing={() => sifreRef.current?.focus()} />
        <Girdi ref={sifreRef} ad="Şifre" value={sifre} onChangeText={setSifre} secureTextEntry={!goster} textContentType="password" autoComplete="current-password" returnKeyType="go" onSubmitEditing={basla} />
        <Dugme ad={goster ? "Şifreyi gizle" : "Şifreyi göster"} tur="sade" kucuk bas={() => setGoster(!goster)} stil={{ alignSelf: "flex-start" }} />
        {hata ? <Uyari tur="hata" metin={hata} /> : null}
        <Dugme ad="Giriş yap" bas={basla} bekliyor={bekliyor} />
        <Dugme ad="Salon sahibiyim, hesap aç" tur="ikincil" bas={() => setKayit(true)} pasif={bekliyor} />
      </Kart>
      <Kart>
        <Yazi kalin>Uygulamayı denemek ister misin?</Yazi>
        <Yazi boy="kucuk" renk="soluk">Örnek bir salonla bütün özellikleri gez. Hesap gerekmez, veriler uydurmadır ve cihazından çıkmaz.</Yazi>
        <Dugme ad="Salon sahibi olarak dene" tur="ikincil" simge="storefront-outline" bas={() => demoAc("sahip")} />
        <Dugme ad="Kuaför olarak dene" tur="ikincil" simge="cut-outline" bas={() => demoAc("kuafor")} />
      </Kart>
      <Yazi boy="kucuk" renk="soluk" stil={{ textAlign: "center" }}>Kuaförsen giriş bilgilerini salon sahibi verir. Şifreni unuttuysan ya da yardım gerekiyorsa bize yaz. Müşteriler randevuyu bu uygulamadan değil, salonun internet sayfasından alır.</Yazi>
      <Dugme ad={ILETISIM_EPOSTA} tur="sade" kucuk bas={() => void Linking.openURL(`mailto:${ILETISIM_EPOSTA}`)} />
      <Dugme ad="Aydınlatma metni" tur="sade" kucuk bas={() => void Linking.openURL(`${SITE}/aydinlatma`)} />
      <Dogrulama acik={dogrula} bitti={(j) => void gir(j)} vazgec={() => setDogrula(false)} hata={() => { setDogrula(false); setHata("Güvenlik doğrulaması yüklenemedi. İnternet bağlantını kontrol edip tekrar dene."); }} />
    </Ekran>
  );
}
