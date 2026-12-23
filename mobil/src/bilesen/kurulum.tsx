import { useQuery } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { usePanel } from "@/oturum";
import { DENEME_GUN } from "@/site";
import { useEylem } from "@/veri/kancalar";
import { Dugme, Kart, Satir, Uyari, Yazi } from "./ui";

// Yeni açılan (hazırlıktaki) salon: yapılacaklar ve yayına alma isteği.
export function Kurulum() {
  const { kaynak, ben, sahip } = usePanel();
  const r = useRouter();
  const u = useQuery({ queryKey: ["uyelik", ben.kullaniciId], queryFn: () => kaynak.uyelik(), enabled: sahip });
  const iste = useEylem(() => kaynak.yayinIste(), { tazele: ["uyelik"] });
  if (!sahip) return <Uyari metin="Salon henüz yayında değil; yayına alınınca randevu eklenebilir." />;
  return (
    <>
      <Kart>
        <Yazi boy="alt" kalin baslik>Salonunu hazırla</Yazi>
        <Yazi boy="kucuk" renk="soluk">Bu adımları tamamla. Salonun yayına alınana kadar müşteriler görmez ve randevu alınmaz.</Yazi>
      </Kart>
      <Kart bosluksuz>
        <Satir simge="storefront-outline" ad="1. Salon bilgileri" alt="Adres, telefon, randevu kuralları" bas={() => r.push("/ayar/salon")} />
        <Satir simge="people-outline" ad="2. Kuaförler" alt="Tek çalışıyorsan kendini ekle" bas={() => r.push("/ayar/kuaforler")} />
        <Satir simge="cut-outline" ad="3. Hizmetler ve fiyatlar" alt="Hazır listeden seç, fiyatını yaz" bas={() => r.push("/ayar/hizmetler")} />
        <Satir simge="time-outline" ad="4. Çalışma saatleri" bas={() => r.push("/ayar/saatler")} />
        <Satir simge="images-outline" ad="5. Fotoğraflar" alt="İsteğe bağlı" son bas={() => r.push("/ayar/fotograflar")} />
      </Kart>
      {u.data?.yayinIstendi ? (
        <Uyari tur="iyi" metin="Talebin alındı. Salonunu doğrulamak için seni arayabiliriz; onaylanınca yayına girer ve ücretsiz denemen başlar." />
      ) : (
        <Kart>
          <Yazi boy="kucuk">{`Hazır olunca haber ver. Salonunu doğrulayıp yayına alırız; ${DENEME_GUN} günlük ücretsiz denemen o gün başlar.`}</Yazi>
          <Dugme ad="Salonumu yayına al" bekliyor={iste.isPending} bas={() => iste.mutate(undefined)} />
        </Kart>
      )}
    </>
  );
}
