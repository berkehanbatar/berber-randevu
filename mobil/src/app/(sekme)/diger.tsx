import { useRouter } from "expo-router";
import { Linking } from "react-native";
import { Ekran, Kart, Satir, Yazi } from "@/bilesen/ui";
import { usePanel } from "@/oturum";
import { ILETISIM_EPOSTA } from "@/site";
import * as Application from "expo-application";

export default function Diger() {
  const { sahip, ben } = usePanel();
  const r = useRouter();
  return (
    <Ekran>
      <Kart bosluksuz>
        <Satir simge="notifications-outline" ad="Bildirim ve geri sayım" alt="Kilit ekranı sayacı, hatırlatma süresi" bas={() => r.push("/ayar/bildirimler")} />
        <Satir simge="time-outline" ad="Çalışma saatleri" alt="Haftalık düzen, izin, ek saat" bas={() => r.push("/ayar/saatler")} />
        <Satir simge="qr-code-outline" ad="Randevu bağlantım" alt="QR kod, boş saatleri paylaş" son bas={() => r.push("/ayar/paylas")} />
      </Kart>
      {sahip ? (
        <Kart bosluksuz>
          <Satir simge="people-outline" ad="Kuaförler" alt="Fiyatlar, fotoğraf, panel hesabı" bas={() => r.push("/ayar/kuaforler")} />
          <Satir simge="cut-outline" ad="Hizmetler" bas={() => r.push("/ayar/hizmetler")} />
          <Satir simge="storefront-outline" ad="Salon bilgileri" alt="Adres, telefon, randevu kuralları" bas={() => r.push("/ayar/salon")} />
          <Satir simge="images-outline" ad="Fotoğraflar" alt="Logo, kapak, galeri" son bas={() => r.push("/ayar/fotograflar")} />
        </Kart>
      ) : null}
      <Kart bosluksuz>
        {sahip && !ben.yoneticiErisimi ? <Satir simge="card-outline" ad="Üyelik" alt="Süre, aylık üyelik, satın alma" bas={() => r.push("/ayar/uyelik")} /> : null}
        <Satir simge="person-circle-outline" ad="Hesabım" alt="Şifre, uygulama kilidi, hesap silme" bas={() => r.push("/ayar/hesap")} />
        <Satir simge="shield-checkmark-outline" ad="Gizlilik" bas={() => r.push("/ayar/gizlilik")} />
        <Satir simge="mail-outline" ad="Yardım" alt={ILETISIM_EPOSTA} son bas={() => void Linking.openURL(`mailto:${ILETISIM_EPOSTA}`).catch(() => {})} />
      </Kart>
      <Yazi boy="mini" renk="soluk" stil={{ textAlign: "center" }}>{`Kuaför Paneli ${Application.nativeApplicationVersion ?? "1.0.0"}\n© 2026 Kuaför Randevun. Tüm hakları saklıdır.`}</Yazi>
    </Ekran>
  );
}
