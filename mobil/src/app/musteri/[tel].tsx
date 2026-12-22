import { useLocalSearchParams, useRouter } from "expo-router";
import { useMemo } from "react";
import { View } from "react-native";
import { RandevuSatiri } from "@/bilesen/randevu";
import { BasHarf, Bolum, Bos, Dugme, Ekran, Kart, Sorgu, Uyari, Yan, Yazi, useSimdi } from "@/bilesen/ui";
import { musteriler } from "@/lib/hesap";
import { ara } from "@/lib/ulas";
import { usePanel } from "@/oturum";
import { fiyatEtiketi, gunAnahtari, gunEtiketi, telefonGoster } from "@/site";
import { useGecmis, useKuaforler } from "@/veri/kancalar";

export default function MusteriKarti() {
  const { tel } = useLocalSearchParams<{ tel: string }>();
  const { salon } = usePanel();
  const router = useRouter();
  const g = useGecmis();
  const kuaforler = useKuaforler();
  const simdi = useSimdi(60_000);
  const m = useMemo(() => musteriler((g.data ?? []).filter((r) => r.customer_phone === tel), Date.now())[0], [g.data, tel]);
  const gun = (iso: string | null) => { if (!iso) return "—"; const e = gunEtiketi(gunAnahtari(new Date(iso), salon.timezone)); return `${e.tarih} ${e.gun}`; };
  return (
    <Ekran>
      <Sorgu s={g}>
        {!m ? <Bos simge="person-outline" ad="Müşteri bulunamadı" alt="Son 13 ayda bu numarayla randevu yok." /> : (
          <>
            <Kart>
              <Yan ara={12}>
                <BasHarf ad={m.ad} boy={52} />
                <View style={{ flex: 1 }}>
                  <Yazi boy="baslik" kalin baslik>{m.ad}</Yazi>
                  <Yazi renk="soluk" secilebilir>{telefonGoster(m.telefon)}</Yazi>
                </View>
              </Yan>
              <Yan>
                <Dugme ad="Ara" tur="ikincil" kucuk simge="call-outline" stil={{ flex: 1 }} bas={() => ara(m.telefon)} />
                <Dugme ad="Randevu ver" kucuk simge="add" stil={{ flex: 1 }} pasif={salon.setup} bas={() => router.push({ pathname: "/randevu/yeni", params: { ad: m.ad === "—" ? "" : m.ad, tel: m.telefon } })} />
              </Yan>
            </Kart>
            <Kart>
              <Yan>{[[String(m.gelen), "geliş"], [String(m.gelmeyen), "gelmedi"], [String(m.iptal), "iptal"]].map(([a, b]) => <Olcu key={b} a={a} b={b} />)}</Yan>
              <Yan>{[[fiyatEtiketi(m.toplam), "toplam"], [m.ortalamaGun ? `${m.ortalamaGun} gün` : "—", "ortalama aralık"], [gun(m.sonGelis), "son geliş"]].map(([a, b]) => <Olcu key={b} a={a} b={b} />)}</Yan>
              <Yazi boy="mini" renk="soluk">Son 13 ayın randevularından hesaplanır.</Yazi>
            </Kart>
            {m.uzaklasti ? (
              <Uyari metin={`Genelde ${m.ortalamaGun} günde bir gelirdi, uzun süredir gelmedi.`} />

            ) : null}
            <Bolum ad="Randevuları" />
            <Kart bosluksuz>{m.randevular.slice(0, 60).map((r, i, l) => <RandevuSatiri key={r.id} r={r} simdi={simdi} tarih adsiz kuafor={kuaforler.data?.find((k) => k.id === r.barber_id)?.name} son={i === l.length - 1} />)}</Kart>
          </>
        )}
      </Sorgu>
    </Ekran>
  );
}
const Olcu = ({ a, b }: { a: string; b: string }) => <View style={{ flex: 1 }} accessible accessibilityLabel={`${b}: ${a}`}><Yazi kalin satir={1}>{a}</Yazi><Yazi boy="mini" renk="soluk">{b}</Yazi></View>;
