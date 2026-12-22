import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useState } from "react";
import { Linking } from "react-native";
import { aboneligiYonet, geriYukle, satinAl, satinAlmaDinle, uyelikFiyati } from "@/lib/satin-al";
import { useOturum } from "@/oturum";
import { DENEME_GUN, gunEtiketi } from "@/site";
import { SITE } from "@/veri/supabase";
import { Dugme, Kart, Satir, Uyari, Yazi, Yukleniyor, bilgiVer, hataMesaji, titre } from "./ui";

// Apple'ın standart kullanım sözleşmesi; abonelik ekranında bağlantısı zorunlu (App Store 3.1.2).
const KOSULLAR = "https://www.apple.com/legal/internet-services/itunes/dev/stdeula/";
const tarih = (gun: string) => `${gunEtiketi(gun).tarih} ${gun.slice(0, 4)}`;

// Satın alma düğmesine basıldı mı: kendiliğinden gelen yenilemede kişiye pencere açılmaz.
let istendi = false;
const bitti = new Set<() => void>();
const istekBitti = () => {
  istendi = false;
  bitti.forEach((b) => b());
};

function useMakbuzIsle() {
  const { kaynak } = useOturum();
  const qc = useQueryClient();
  return useCallback(
    async (makbuz: string) => {
      const bitis = await kaynak.uyelikIsle(makbuz);
      await Promise.all([qc.invalidateQueries({ queryKey: ["ben"] }), qc.invalidateQueries({ queryKey: ["uyelik"] })]);
      return bitis;
    },
    [kaynak, qc],
  );
}

// Görünmez: sahip uygulamadayken App Store işlemlerini dinler (satın alma, yenileme, yarım kalan).
export function UyelikDinleyici() {
  const isle = useMakbuzIsle();
  useEffect(
    () =>
      satinAlmaDinle(
        async (makbuz) => {
          const kisi = istendi;
          try {
            const bitis = await isle(makbuz);
            if (kisi) {
              titre("iyi");
              bilgiVer("Üyeliğin açıldı", `Teşekkürler. Üyeliğin ${tarih(bitis)} gününe kadar geçerli; internet sitesinde de açıldı.`);
            }
          } catch (e) {
            if (kisi) bilgiVer("Üyelik henüz işlenemedi", `${hataMesaji(e)} Ödemen kaybolmaz: uygulamayı yeniden açınca ya da “Satın almayı geri yükle”ye dokununca tekrar denenir.`);
            throw e;
          } finally {
            if (kisi) istekBitti();
          }
        },
        (h) => {
          if (!istendi) return;
          istekBitti();
          if (h === "onay-bekliyor") bilgiVer("Onay bekleniyor", "Satın alma onaylanınca üyeliğin kendiliğinden açılır.");
          else if (h === "hata") bilgiVer("Satın alınamadı", "App Store işlemi tamamlayamadı. Ücret alınmadı; biraz sonra tekrar dene.");
        },
      ),
    [isle],
  );
  return null;
}

export function UyelikKarti() {
  const { kaynak, ben } = useOturum();
  const isle = useMakbuzIsle();
  const [bekliyor, setBekliyor] = useState(istendi);
  const [yukluyor, setYukluyor] = useState(false);
  const u = useQuery({ queryKey: ["uyelik", ben?.kullaniciId], queryFn: () => kaynak.uyelik() });
  const f = useQuery({ queryKey: ["uyelik-fiyat", kaynak.demo], queryFn: () => (kaynak.demo ? "₺999,00" : uyelikFiyati()), staleTime: 10 * 60_000, retry: 1 });
  useEffect(() => {
    const b = () => setBekliyor(false);
    bitti.add(b);
    return () => void bitti.delete(b);
  }, []);

  const al = async () => {
    if (kaynak.demo) return bilgiVer("Demo", "Demoda satın alma yapılmaz. Üyelik kendi salonunun hesabıyla alınır.");
    if (!ben?.salon) return;
    istendi = true;
    setBekliyor(true);
    try {
      await satinAl(ben.salon.id);
    } catch {
      // Vazgeçme ve hata dinleyiciye de düşer; dinleyici haber vermediyse düğme burada serbest kalır.
      istekBitti();
    }
  };
  const geri = async () => {
    if (kaynak.demo) return bilgiVer("Demo", "Demoda geri yüklenecek satın alma yok.");
    setYukluyor(true);
    try {
      const n = await geriYukle(async (m) => void (await isle(m)));
      bilgiVer(n ? "Üyelik geri yüklendi" : "Satın alma bulunamadı", n ? "Üyeliğin bu salona işlendi." : "Bu Apple hesabında etkin bir üyelik yok.");
    } catch (e) {
      bilgiVer("Geri yüklenemedi", hataMesaji(e));
    } finally {
      setYukluyor(false);
    }
  };

  if (u.isPending) return <Yukleniyor />;
  if (u.isError) return <Uyari tur="hata" metin={hataMesaji(u.error)}><Dugme ad="Tekrar dene" tur="ikincil" kucuk bas={() => void u.refetch()} /></Uyari>;
  const d = u.data;
  if (d.hazirlik) {
    return (
      <Kart>
        <Yazi kalin>Şimdi ödeme gerekmez</Yazi>
        <Yazi boy="kucuk" renk="soluk">{`Salonun yayına alınınca ${DENEME_GUN} günlük ücretsiz denemen başlar. Üyeliği o süre içinde buradan alabilirsin.`}</Yazi>
      </Kart>
    );
  }
  return (
    <>
      <Kart bosluksuz>
        <Satir ad="Durum" deger={d.kapali ? "Süresi doldu" : d.apple ? "Üyelik etkin" : d.deneme ? "Ücretsiz deneme" : "Üyelik etkin"} />
        <Satir ad={d.kapali ? "Bittiği gün" : "Bitiş"} deger={tarih(d.bitis)} son />
      </Kart>
      {d.apple ? (
        <Kart>
          <Yazi boy="kucuk">Üyeliğin App Store üzerinden her ay kendiliğinden yenilenir. İptal edersen ödediğin sürenin sonuna kadar kullanırsın.</Yazi>
          <Dugme ad="Üyeliği yönet ya da iptal et" tur="ikincil" bas={() => void aboneligiYonet().catch(() => {})} />
        </Kart>
      ) : (
        <Kart>
          <Yazi boy="alt" kalin baslik>Aylık üyelik</Yazi>
          {f.data ? <Yazi boy="baslik" kalin>{`${f.data} / ay`}</Yazi> : null}
          {["Salonun internet sayfası ve internetten randevu", "Takvim, geri sayım, bildirim ve raporlar", "Bütün kuaförlerin için panel hesabı, ek ücret yok"].map((x) => <Yazi key={x} boy="kucuk">{`✓ ${x}`}</Yazi>)}
          {!d.kapali ? <Yazi boy="kucuk" renk="soluk">Kalan günlerin yanmaz: 1 ay, mevcut sürenin sonuna eklenir.</Yazi> : null}
          {f.isPending ? <Yukleniyor /> : f.data ? (
            <Dugme ad={`Üye ol: ${f.data} / ay`} bas={() => void al()} bekliyor={bekliyor} pasif={yukluyor} />
          ) : (
            <Uyari metin="App Store'a şu an ulaşılamıyor."><Dugme ad="Tekrar dene" tur="ikincil" kucuk bas={() => void f.refetch()} /></Uyari>
          )}
          <Yazi boy="mini" renk="soluk">Ödeme Apple hesabından alınır. Üyelik, dönem bitmeden en az 24 saat önce iptal edilmezse her ay aynı ücretle kendiliğinden yenilenir. İstediğin an iPhone Ayarlar → Apple Hesabı → Abonelikler bölümünden iptal edebilirsin.</Yazi>
          <Dugme ad="Satın almayı geri yükle" tur="sade" kucuk bas={() => void geri()} bekliyor={yukluyor} pasif={bekliyor} />
        </Kart>
      )}
      <Dugme ad="Kullanım koşulları" tur="sade" kucuk bas={() => void Linking.openURL(KOSULLAR)} />
      <Dugme ad="Aydınlatma metni" tur="sade" kucuk bas={() => void Linking.openURL(`${SITE}/aydinlatma/salon`)} />
    </>
  );
}
