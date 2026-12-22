import { Linking } from "react-native";
import { Dugme, Ekran, Kart, Yazi } from "@/bilesen/ui";
import { usePanel } from "@/oturum";
import { metin } from "@/site";
import { SITE } from "@/veri/supabase";

export default function Gizlilik() {
  const { sahip } = usePanel();
  const m = metin.panel.hesap;
  return (
    <Ekran>
      <Kart>
        <Yazi boy="alt" kalin baslik>{sahip ? m.sahipAydinlatmaBaslik : m.berberAydinlatmaBaslik}</Yazi>
        {(sahip ? m.sahipAydinlatma : m.berberAydinlatma).flat().map((p, i) => <Yazi key={i} boy="kucuk">{p}</Yazi>)}
      </Kart>
      <Dugme ad="Müşteri aydınlatma metni" tur="ikincil" simge="open-outline" bas={() => void Linking.openURL(`${SITE}/aydinlatma`)} />
    </Ekran>
  );
}
