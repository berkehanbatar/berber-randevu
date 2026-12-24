import AsyncStorage from "@react-native-async-storage/async-storage";
import odakBagla from "@/lib/odak";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import * as LocalAuthentication from "expo-local-authentication";
import { Stack, useRouter } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useCallback, useEffect, useRef, useState } from "react";
import { AppState, Platform, View } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { Esitleyici } from "@/bilesen/esitleyici";
import { Giris } from "@/bilesen/giris";
import { KapaliEkran } from "@/bilesen/kapali";
import { KodEkrani } from "@/bilesen/kod";
import { UyelikDinleyici } from "@/bilesen/uyelik";
import { Yonetim } from "@/bilesen/yonetim";
import { Bos, Dugme, Ekran, SimgeDugme, Yazi, Yukleniyor, bilgiVer, hataMesaji } from "@/bilesen/ui";
import { SeritAlani } from "@/bilesen/serit";
import { OturumSaglayici, useOturum } from "@/oturum";
import { useTema } from "@/tema";

// Bildirimden ya da bağlantıdan açılan sayfanın altında da ana sayfa olsun: geri tuşu hep çalışır.
export const unstable_settings = { anchor: "(sekme)" };

odakBagla();
const istemci = new QueryClient({ defaultOptions: { queries: { retry: 2, gcTime: 10 * 60_000 }, mutations: { retry: 0 } } });

export default function Kok() {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <QueryClientProvider client={istemci}>
          <OturumSaglayici>
            <StatusBar style="auto" />
            <Kapi />
          </OturumSaglayici>
        </QueryClientProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

// Oturum ve salon durumuna göre: giriş, kapalı ekranı ya da panel.
function Kapi() {
  const { kaynak, ben, hata, yenile, cikis, salonAcik, kendiSalonumuAc } = useOturum();
  const t = useTema();
  const [kilitli, ac] = useKilit(!!ben, ben?.yonetici === true);

  if (ben === undefined) {
    return hata ? (
      <Ekran ustBosluk>
        <Bos simge="cloud-offline-outline" ad="Panele bağlanılamadı" alt={hataMesaji(hata)}>
          <Dugme ad="Tekrar dene" bas={() => void yenile()} />
          <Dugme ad="Çıkış yap" tur="sade" bas={() => void cikis()} />
        </Bos>
      </Ekran>
    ) : (
      <View style={{ flex: 1, backgroundColor: t.zemin, justifyContent: "center" }}><Yukleniyor /></View>
    );
  }
  if (!ben) return <Giris />;
  if (ben.kodGerekli) return <KodEkrani />;
  // Başkasının salonundaki yöneticinin telefonuna o salonun geri sayımı ve widget'ı yazılmaz.
  const esitle = ben.salon && ben.durum === "acik" && !ben.sifreDegismeli && !ben.yoneticiErisimi;
  if (kilitli === null) return <View style={{ flex: 1, backgroundColor: t.zemin }}>{esitle ? <Esitleyici dokun={bosver} /> : null}</View>;
  if (kilitli) {
    return (
      <View style={{ flex: 1, backgroundColor: t.zemin, justifyContent: "center", padding: 32, gap: 16 }}>
        <Yazi boy="baslik" kalin stil={{ textAlign: "center" }}>Kuaför Paneli kilitli</Yazi>
        <Dugme ad="Kilidi aç" simge="lock-open-outline" bas={ac} />
        <Dugme ad="Çıkış yap" tur="sade" bas={() => void cikis()} />
        {esitle ? <Esitleyici dokun={bosver} /> : null}
      </View>
    );
  }
  if (ben.yonetici && (!salonAcik || !ben.salon || ben.durum !== "acik")) return <>{esitle ? <Esitleyici dokun={kendiSalonumuAc} /> : null}<Yonetim /></>;
  // App Store işlemleri yalnız gerçek salon sahibinde dinlenir (süresi dolmuşken de).
  const dinleyici = !kaynak.demo && ben.rol === "sahip" && ben.salon && !ben.yoneticiErisimi ? <UyelikDinleyici /> : null;
  if (ben.durum !== "acik" || ben.sifreDegismeli) return <>{dinleyici}<KapaliEkran /></>;
  // Alttan açılan pencerelerde görünen kapatma tuşu; aşağı kaydırmak da kapatır.
  const modal = { presentation: "modal" as const, headerLeft: () => <GeriTusu /> };
  return (
    <>
      {dinleyici}
      {esitle ? <Esitleyici /> : null}
      <Stack
        screenOptions={{
          headerBackButtonDisplayMode: "minimal", headerTintColor: t.vurgu, headerTitleStyle: { color: t.yazi }, headerStyle: { backgroundColor: t.zemin }, headerShadowVisible: false,
          // Verilmezse iPhone başlık tuşlarının zeminini hep açık temada çizer; koyu temada tuş görünmez.
          headerUserInterfaceStyle: t.koyu ? "dark" : "light",
          headerRight: () => <AnaSayfaTusu />,
          contentStyle: { backgroundColor: t.zemin },
        }}
      >
        <Stack.Screen name="(sekme)" options={{ headerShown: false, title: "Panel" }} />
        <Stack.Screen name="randevu/yeni" options={{ ...modal, title: "Yeni randevu" }} />
        <Stack.Screen name="randevu/kapidan" options={{ ...modal, title: "Kapıdan geldi" }} />
        <Stack.Screen name="randevu/gecikme" options={{ ...modal, title: "Gecikiyorum" }} />
        <Stack.Screen name="randevu/[id]" options={{ ...modal, title: "Randevu" }} />
        <Stack.Screen name="musteri/[tel]" options={{ title: "Müşteri" }} />
        {/* Salonu yönetme sayfaları yalnız sahibe açılır; kuaför adresle de giremez (yetki ayrıca sunucuda). */}
        <Stack.Protected guard={ben.rol === "sahip"}>
          <Stack.Screen name="ayar/kuaforler" options={{ title: "Kuaförler" }} />
          <Stack.Screen name="ayar/kuafor/[id]" options={{ title: "Kuaför" }} />
          <Stack.Screen name="ayar/hizmetler" options={{ title: "Hizmetler ve fiyatlar" }} />
          <Stack.Screen name="ayar/hizmet/[id]" options={{ title: "Hizmet" }} />
          <Stack.Screen name="ayar/salon" options={{ title: "Salon bilgileri" }} />
          <Stack.Screen name="ayar/fotograflar" options={{ title: "Fotoğraflar" }} />
          <Stack.Screen name="ayar/uyelik" options={{ title: "Üyelik" }} />
        </Stack.Protected>
        <Stack.Screen name="ayar/saatler" options={{ title: "Çalışma saatleri" }} />
        <Stack.Screen name="ayar/paylas" options={{ title: "Randevu bağlantım" }} />
        <Stack.Protected guard={!ben.yoneticiErisimi}>
          <Stack.Screen name="ayar/bildirimler" options={{ title: "Bildirim ve geri sayım" }} />
        </Stack.Protected>
        <Stack.Protected guard={ben.yonetici}>
          <Stack.Screen name="ayar/odeme" options={{ title: "Üyelik ve ödeme" }} />
        </Stack.Protected>
        <Stack.Screen name="ayar/hesap" options={{ title: "Hesabım" }} />
        <Stack.Screen name="ayar/sifre" options={{ title: "Şifre değiştir" }} />
        <Stack.Screen name="ayar/gizlilik" options={{ title: "Gizlilik" }} />
        <Stack.Screen name="ayar/lisanslar" options={{ title: "Açık kaynak lisansları" }} />
        <Stack.Screen name="+not-found" options={{ title: "Bulunamadı" }} />
      </Stack>
      <SeritAlani />
    </>
  );
}

const bosver = () => {};
const GeriTusu = () => {
  const r = useRouter();
  return <SimgeDugme simge="close" ad="Kapat" bas={() => (r.canGoBack() ? r.back() : r.replace("/"))} />;
};
const AnaSayfaTusu = () => {
  const r = useRouter();
  return <SimgeDugme simge="home-outline" ad="Ana sayfa" bas={() => r.dismissTo("/")} />;
};

// Face ID kilidi: açılışta ve 2 dakikadan uzun arka planda kalınca. İsteğe bağlı (Hesabım);
// yöneticide zorunlu, çünkü bu hesap bütün salonların müşteri bilgisini açar.
function useKilit(oturumVar: boolean, zorunlu: boolean): [boolean | null, () => void] {
  // null = kilit ayarı henüz okunmadı (içerik bir an bile görünmesin)
  const [kilitli, setKilitli] = useState<boolean | null>(Platform.OS === "web" ? false : null);
  const cikis = useRef(0);
  const ac = useCallback(() => {
    void LocalAuthentication.getEnrolledLevelAsync().then((d) => {
      if (d === LocalAuthentication.SecurityLevel.NONE) bilgiVer("Telefonda parola yok", "Kilidi açmak için önce iPhone Ayarlar'dan parola ya da Face ID ayarla.");
    }).catch(() => {});
    void LocalAuthentication.authenticateAsync({ promptMessage: "Kuaför Paneli kilidini aç", cancelLabel: "Vazgeç" }).then((s) => s.success && setKilitli(false));
  }, []);
  useEffect(() => {
    if (!oturumVar || Platform.OS === "web") return;
    const kilitle = async () => {
      if (!zorunlu && (await AsyncStorage.getItem("kilit").catch(() => null)) !== "1") return setKilitli(false);
      setKilitli(true);
      ac();
    };
    void kilitle();
    const a = AppState.addEventListener("change", (d) => {
      if (d === "background") cikis.current = Date.now();
      else if (d === "active" && cikis.current && Date.now() - cikis.current > 120_000) {
        cikis.current = 0;
        void kilitle();
      }
    });
    return () => a.remove();
  }, [oturumVar, zorunlu, ac]);
  return [kilitli, ac];
}
