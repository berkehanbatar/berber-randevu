import AsyncStorage from "@react-native-async-storage/async-storage";
import * as LocalAuthentication from "expo-local-authentication";
import { useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { Anahtar, Bolum, Dugme, Ekran, Kart, Onay, Satir, Yazi, bilgiVer, hataMesaji, sor, titre } from "@/bilesen/ui";
import { ara } from "@/lib/ulas";
import { useOturum, usePanel } from "@/oturum";
import { gunAnahtari, gunEtiketi, metin, saatEtiketi, telefonGoster } from "@/site";
import type { SilinecekRandevu } from "@/veri/tipler";

export default function Hesap() {
  const { kaynak, ben, salon, sahip } = usePanel();
  const { cikis, yenile } = useOturum();
  const router = useRouter();
  const [kilit, setKilit] = useState(false);
  const [silme, setSilme] = useState<SilinecekRandevu[] | null>(null);
  const [onay, setOnay] = useState(false);
  const [bekliyor, setBekliyor] = useState(false);
  useEffect(() => void AsyncStorage.getItem("kilit").then((v) => setKilit(v === "1")), []);
  const m = metin.panel.salonSil;

  const kilitDegis = async (v: boolean) => {
    if (v && !(await LocalAuthentication.isEnrolledAsync().catch(() => false))) return bilgiVer("Face ID kurulu değil", "Önce iPhone Ayarlar'dan Face ID ya da parola ayarla.");
    if (!(await LocalAuthentication.authenticateAsync({ promptMessage: "Uygulama kilidini değiştir", cancelLabel: "Vazgeç" })).success) return;
    await AsyncStorage.setItem("kilit", v ? "1" : "0");
    setKilit(v);
  };
  const dene = async (is: () => Promise<unknown>) => {
    setBekliyor(true);
    try { await is(); } catch (e) { titre("hata"); bilgiVer("Olmadı", hataMesaji(e)); } finally { setBekliyor(false); }
  };
  const uyelik = ben.uyelikBitis ? gunEtiketi(ben.uyelikBitis.slice(0, 10)) : null;
  return (
    <Ekran>
      <Kart bosluksuz>
        <Satir ad="Salon" deger={salon.name} />
        <Satir ad="Hesap" deger={kaynak.demo ? "Demo" : ben.eposta} />
        <Satir ad="Yetki" deger={ben.yoneticiErisimi ? "Platform yöneticisi" : sahip ? "Salon sahibi" : "Kuaför"} son={!uyelik} />
        {uyelik ? <Satir ad="Kullanım süresi" deger={`${uyelik.tarih} ${ben.uyelikBitis!.slice(0, 4)}`} son /> : null}
      </Kart>
      <Kart bosluksuz>
        <Satir simge="key-outline" ad="Şifre değiştir" bas={() => router.push("/ayar/sifre")} />
        <Anahtar son ad="Uygulama kilidi" alt={ben.yonetici ? "Yönetici hesabında hep açık" : "Açılışta Face ID ya da parola sorulur"} pasif={ben.yonetici} acik={ben.yonetici || kilit} degis={(v) => void kilitDegis(v)} />
      </Kart>
      <Dugme ad="Çıkış yap" tur="ikincil" simge="log-out-outline" bas={() => void sor("Çıkış yapılsın mı?", "Bu telefondaki bildirimler ve geri sayım da kapanır.", "Çıkış yap").then((e) => { if (e) void cikis(); })} />
      {ben.yoneticiErisimi ? null : (
        <>
          <Bolum ad={sahip ? m.baslik : "Hesabımı sil"} />
          {sahip ? (
            <Kart>
              <Yazi boy="kucuk" renk="soluk">App Store üyeliğin varsa onu ayrıca iptal etmen gerekir: Diğer → Üyelik.</Yazi>
              <Yazi boy="kucuk" renk="soluk">{`${m.aciklama} Giriş hesabın da salonla birlikte silinir.`}</Yazi>
              {silme === null ? (
                <Dugme ad="Salonu ve hesabımı sil" tur="tehlike" bekliyor={bekliyor} bas={() => void dene(async () => setSilme(await kaynak.silmeOnizle()))} />
              ) : (
                <>
                  {m.uyarilar.map((u) => <Yazi key={u} boy="kucuk">{`• ${u}`}</Yazi>)}
                  <Yazi kalin>{silme.length ? m.randevuBaslik(silme.length) : m.randevuYok}</Yazi>
                  {silme.length ? <Yazi boy="kucuk" renk="soluk">{m.randevuAciklama}</Yazi> : null}
                  {silme.map((r) => <Satir key={r.id} ad={`${gunEtiketi(gunAnahtari(new Date(r.starts_at), salon.timezone)).tarih} ${saatEtiketi(r.starts_at, salon.timezone)} ${r.customer_name}`} deger={r.customer_phone ? telefonGoster(r.customer_phone) : undefined} bas={r.customer_phone ? () => ara(r.customer_phone) : undefined} />)}
                  <Onay metin={m.anladim} acik={onay} degis={setOnay} />
                  <Dugme ad={m.onay} tur="tehlike" pasif={!onay} bekliyor={bekliyor} bas={() => void dene(async () => { await kaynak.silmeIste(); await yenile(); })} />
                  <Dugme ad="Vazgeç" tur="sade" kucuk bas={() => { setSilme(null); setOnay(false); }} />
                </>
              )}
            </Kart>
          ) : (
            <Kart>
              <Yazi boy="kucuk" renk="soluk">Giriş hesabın ve e-posta adresin hemen silinir, geri alınamaz. İşlediğin randevular salonun kaydı olarak kalır.</Yazi>
              <Dugme ad="Hesabımı sil" tur="tehlike" bekliyor={bekliyor} bas={() => void sor("Hesabın silinsin mi?", "Bu işlem geri alınamaz. Yeniden girmek için salon sahibinin yeni hesap açması gerekir.", "Kalıcı olarak sil", true).then((e) => { if (e) void dene(async () => { await kaynak.hesabimiSil(); await cikis(); }); })} />
            </Kart>
          )}
        </>
      )}
    </Ekran>
  );
}
