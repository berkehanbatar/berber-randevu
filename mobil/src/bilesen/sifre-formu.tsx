import { useState } from "react";
import { useOturum } from "@/oturum";
import { hataMetni } from "@/site";
import { Dogrulama } from "./dogrulama";
import { Dugme, Girdi, Kart, Uyari, bilgiVer, hataMesaji, titre } from "./ui";

export function SifreFormu({ bitti }: { bitti?: () => void }) {
  const { kaynak, yenile } = useOturum();
  const [mevcut, setMevcut] = useState("");
  const [yeni, setYeni] = useState("");
  const [tekrar, setTekrar] = useState("");
  const [hata, setHata] = useState("");
  const [dogrula, setDogrula] = useState(false);
  const [bekliyor, setBekliyor] = useState(false);
  const basla = () => {
    const h = !mevcut ? "CURRENT_PASSWORD_WRONG" : yeni.length < 8 ? "WEAK_PASSWORD" : yeni !== tekrar ? "PASSWORD_MISMATCH" : yeni === mevcut ? "SAME_PASSWORD" : "";
    setHata(h && hataMetni(h));
    if (!h) kaynak.demo ? void gonder("") : setDogrula(true);
  };
  const gonder = async (jeton: string) => {
    setDogrula(false);
    setBekliyor(true);
    try {
      await kaynak.sifreDegistir(mevcut, yeni, jeton);
      titre("iyi");
      bilgiVer("Şifren değişti.");
      await yenile();
      bitti?.();
    } catch (e) {
      titre("hata");
      setHata(hataMesaji(e));
    } finally {
      setBekliyor(false);
    }
  };
  return (
    <Kart>
      <Girdi ad="Mevcut şifre" value={mevcut} onChangeText={setMevcut} secureTextEntry textContentType="password" autoComplete="current-password" />
      <Girdi ad="Yeni şifre" value={yeni} onChangeText={setYeni} secureTextEntry textContentType="newPassword" autoComplete="new-password" aciklama="En az 8 karakter." />
      <Girdi ad="Yeni şifre (tekrar)" value={tekrar} onChangeText={setTekrar} secureTextEntry textContentType="newPassword" autoComplete="new-password" />
      {hata ? <Uyari tur="hata" metin={hata} /> : null}
      <Dugme ad="Şifreyi değiştir" bas={basla} bekliyor={bekliyor} />
      <Dogrulama acik={dogrula} bitti={(j) => void gonder(j)} vazgec={() => setDogrula(false)} hata={() => { setDogrula(false); setHata("Güvenlik doğrulaması yüklenemedi. Tekrar dene."); }} />
    </Kart>
  );
}
