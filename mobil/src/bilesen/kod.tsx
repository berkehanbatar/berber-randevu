import { useState } from "react";
import { useOturum } from "@/oturum";
import { metin } from "@/site";
import { Dugme, Ekran, Girdi, Kart, Yazi, hataMesaji, titre } from "./ui";

// 2 adımlı doğrulaması açık yönetici, şifreden sonra kodu burada girer (migration 63).
export function KodEkrani() {
  const { kaynak, yenile, cikis } = useOturum();
  const m = metin.yonetim.ikiAdim;
  const [kod, setKod] = useState("");
  const [hata, setHata] = useState("");
  const [bekliyor, setBekliyor] = useState(false);
  const dogrula = async () => {
    setBekliyor(true);
    setHata("");
    try {
      await kaynak.kodDogrula(kod);
      titre("iyi");
      await yenile();
    } catch (e) {
      titre("hata");
      setHata(hataMesaji(e));
    } finally {
      setBekliyor(false);
    }
  };
  return (
    <Ekran ustBosluk>
      <Yazi boy="baslik" kalin baslik>{m.girisBaslik}</Yazi>
      <Yazi renk="soluk">{m.girisAciklama}</Yazi>
      <Kart>
        <Girdi ad={m.kod} value={kod} onChangeText={(x) => setKod(x.replace(/\D/g, "").slice(0, 6))} keyboardType="number-pad" textContentType="oneTimeCode" autoComplete="one-time-code" hata={hata || undefined} />
        <Dugme ad={m.dogrula} bas={() => void dogrula()} pasif={kod.length !== 6} bekliyor={bekliyor} />
      </Kart>
      <Dugme ad="Çıkış yap" tur="sade" bas={() => void cikis()} />
    </Ekran>
  );
}
