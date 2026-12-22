import { useOturum } from "@/oturum";
import { ILETISIM_EPOSTA, gunEtiketi, gunAnahtari } from "@/site";
import { SifreFormu } from "./sifre-formu";
import { Bos, Dugme, Ekran, Kart, Yazi, sor } from "./ui";
import { UyelikKarti } from "./uyelik";
import { useEylem } from "@/veri/kancalar";

// Panelin açılmadığı durumlar. Süresi dolan salonun sahibi buradan üyelik alır ya da hesabını siler.
export function KapaliEkran() {
  const { ben, kaynak, yenile, cikis } = useOturum();
  const geri = useEylem(() => kaynak.silmeIptal(), { tazele: ["ben"] });
  const sil = useEylem(() => kaynak.silmeIste(), { tazele: ["ben"] });
  if (!ben) return null;
  const cik = <Dugme ad="Çıkış yap" tur="sade" bas={() => void cikis()} />;
  if (ben.sifreDegismeli && ben.durum === "acik") {
    return (
      <Ekran ustBosluk>
        <Yazi boy="baslik" kalin baslik>Önce şifreni belirle</Yazi>
        <Yazi renk="soluk">Hesabın geçici bir şifreyle açıldı. Devam etmek için kendi şifreni belirle.</Yazi>
        <SifreFormu />
        {cik}
      </Ekran>
    );
  }
  if (ben.durum === "silinecek" && ben.silinmeTarihi) {
    const g = gunEtiketi(gunAnahtari(new Date(ben.silinmeTarihi), ben.salon?.timezone ?? "Europe/Istanbul"));
    return (
      <Ekran ustBosluk>
        <Yazi boy="baslik" kalin baslik>Salonun silinecek</Yazi>
        <Kart>
          <Yazi>{`${ben.salon?.name ?? "Salonun"} ${g.tarih} ${g.gun} günü kalıcı olarak silinecek. O zamana kadar vazgeçebilirsin.`}</Yazi>
          <Dugme ad="Silmekten vazgeç" bas={() => geri.mutate(undefined)} bekliyor={geri.isPending} />
        </Kart>
        {cik}
      </Ekran>
    );
  }
  if (ben.durum === "suresi-doldu" && ben.rol === "sahip" && !ben.yoneticiErisimi) {
    return (
      <Ekran ustBosluk>
        <Yazi boy="baslik" kalin baslik>Üyeliğinin süresi doldu</Yazi>
        <Yazi renk="soluk">{`${ben.salon?.name ?? "Salonun"} şu an yayında değil. Üye olunca panelin ve salon sayfan olduğu gibi geri gelir; kayıtların duruyor.`}</Yazi>
        <UyelikKarti />
        <Dugme ad="Yeniden kontrol et" tur="ikincil" bas={() => void yenile()} />
        {cik}
        <Dugme
          ad="Salonu ve hesabımı sil" tur="sade" kucuk bekliyor={sil.isPending}
          bas={() => void sor("Salon ve hesabın silinsin mi?", "7 gün içinde vazgeçebilirsin, sonra kalıcı olarak silinir. Yaklaşan randevular iptal edilir. App Store üyeliğin varsa onu ayrıca iptal etmen gerekir.", "Sil", true).then((e) => { if (e) sil.mutate(undefined); })}
        />
      </Ekran>
    );
  }
  const m = {
    "suresi-doldu": ["Panel şu an kapalı", "Salonunun kullanım süresi doldu."],
    pasif: ["Panel şu an kapalı", "Salonun şu an yayında değil."],
    "salon-yok": ["Bağlı salon yok", "Bu hesap bir salona bağlı değil. Kuaförsen salon sahibinin seni aktif etmesi gerekir."],
    silinecek: ["Panel şu an kapalı", "Salonun şu an yayında değil."],
    acik: ["", ""],
  }[ben.durum];
  return (
    <Ekran ustBosluk>
      <Bos simge="lock-closed-outline" ad={m[0]} alt={`${m[1]} Sorun varsa ${ILETISIM_EPOSTA} adresine yazabilirsin.`}>
        <Dugme ad="Yeniden kontrol et" bas={() => void yenile()} />
        {cik}
      </Bos>
    </Ekran>
  );
}
