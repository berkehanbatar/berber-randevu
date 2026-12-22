import Ionicons from "@expo/vector-icons/Ionicons";
import * as Haptics from "expo-haptics";
import { useEffect, useState, type ComponentProps, type ComponentRef, type ReactNode, type Ref } from "react";
import {
  ActivityIndicator, Alert, KeyboardAvoidingView, Platform, Pressable, RefreshControl, ScrollView, Switch, Text, TextInput, View,
  type StyleProp, type TextInputProps, type TextStyle, type ViewStyle,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTema, type Renkler } from "@/tema";

export type Simge = ComponentProps<typeof Ionicons>["name"];
const web = Platform.OS === "web";

// ------------------------------------------------------------------ yazı
const BOY = { dev: 34, baslik: 22, alt: 17, govde: 16, kucuk: 14, mini: 12 } as const;
export function Yazi(p: { children: ReactNode; boy?: keyof typeof BOY; kalin?: boolean; renk?: keyof Renkler; satir?: number; stil?: StyleProp<TextStyle>; baslik?: boolean; secilebilir?: boolean }) {
  const t = useTema();
  const b = p.boy ?? "govde";
  return (
    <Text
      accessibilityRole={p.baslik ? "header" : undefined}
      numberOfLines={p.satir}
      selectable={p.secilebilir}
      maxFontSizeMultiplier={b === "dev" ? 1.3 : 1.8}
      style={[{ color: t[p.renk ?? "yazi"] as string, fontSize: BOY[b], lineHeight: Math.round(BOY[b] * 1.35), fontWeight: p.kalin ? "600" : "400" }, p.stil]}
    >
      {p.children}
    </Text>
  );
}

// ------------------------------------------------------------------ yerleşim
export function Ekran(p: { children: ReactNode; yenile?: () => Promise<unknown>; altBosluk?: number; ustBosluk?: boolean }) {
  const t = useTema();
  const k = useSafeAreaInsets();
  const [donuyor, setDonuyor] = useState(false);
  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: t.zemin }} behavior={Platform.OS === "ios" ? "padding" : undefined} keyboardVerticalOffset={p.ustBosluk ? 0 : 60}>
      <ScrollView
        contentContainerStyle={{ padding: 16, paddingTop: p.ustBosluk ? k.top + 12 : 16, paddingBottom: k.bottom + (p.altBosluk ?? 32), gap: 14, width: "100%", maxWidth: 760, alignSelf: "center" }}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
        refreshControl={
          p.yenile ? (
            <RefreshControl
              refreshing={donuyor}
              tintColor={t.soluk}
              onRefresh={() => {
                setDonuyor(true);
                void p.yenile!().finally(() => setDonuyor(false));
              }}
            />
          ) : undefined
        }
      >
        {p.children}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
export function Kart(p: { children: ReactNode; stil?: StyleProp<ViewStyle>; renk?: keyof Renkler; bosluksuz?: boolean }) {
  const t = useTema();
  return (
    <View style={[{ backgroundColor: t[p.renk ?? "kart"] as string, borderRadius: 16, borderCurve: "continuous", padding: p.bosluksuz ? 0 : 16, gap: p.bosluksuz ? 0 : 10, borderWidth: p.renk ? 0 : 1, borderColor: t.cizgi, overflow: "hidden" }, p.stil]}>
      {p.children}
    </View>
  );
}
export const Yan = (p: { children: ReactNode; ara?: number; sar?: boolean; stil?: StyleProp<ViewStyle> }) => (
  <View style={[{ flexDirection: "row", alignItems: "center", gap: p.ara ?? 8, flexWrap: p.sar ? "wrap" : "nowrap" }, p.stil]}>{p.children}</View>
);
export const Bolum = (p: { ad: string; sag?: ReactNode }) => (
  <Yan stil={{ justifyContent: "space-between", marginTop: 6 }}>
    <Yazi boy="alt" kalin baslik>{p.ad}</Yazi>
    {p.sag}
  </Yan>
);

// ------------------------------------------------------------------ düğmeler
export function Dugme(p: {
  ad: string; bas: () => void; tur?: "ana" | "ikincil" | "tehlike" | "iyi" | "sade"; simge?: Simge; pasif?: boolean; bekliyor?: boolean; kucuk?: boolean; stil?: StyleProp<ViewStyle>; ipucu?: string;
}) {
  const t = useTema();
  const [zemin, yazi, cizgi] = {
    ana: [t.ana, t.anaYazi, t.ana], ikincil: [t.kart, t.yazi, t.cizgi], tehlike: [t.hataZemin, t.hata, t.hataZemin], iyi: [t.iyiZemin, t.iyi, t.iyiZemin], sade: ["transparent", t.vurgu, "transparent"],
  }[p.tur ?? "ana"];
  const kapali = p.pasif || p.bekliyor;
  const renk = p.pasif ? t.soluk : yazi;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={p.ad}
      accessibilityHint={p.ipucu}
      accessibilityState={{ disabled: !!kapali, busy: !!p.bekliyor }}
      disabled={kapali}
      onPress={p.bas}
      hitSlop={p.kucuk ? 4 : 0}
      style={({ pressed }) => [
        { minHeight: p.kucuk ? 40 : 50, borderRadius: 12, borderCurve: "continuous", paddingHorizontal: p.kucuk ? 12 : 16, paddingVertical: 8, flexDirection: "row", gap: 7, alignItems: "center", justifyContent: "center", backgroundColor: p.pasif ? t.pasif : zemin, borderWidth: 1, borderColor: p.pasif ? t.pasif : cizgi, opacity: p.bekliyor ? 0.6 : pressed ? 0.7 : 1 },
        p.stil,
      ]}
    >
      {p.bekliyor ? <ActivityIndicator color={yazi} /> : p.simge ? <Ionicons name={p.simge} size={p.kucuk ? 17 : 19} color={renk} /> : null}
      <Text numberOfLines={2} style={{ color: renk, fontSize: p.kucuk ? 15 : 16, fontWeight: "600", flexShrink: 1, textAlign: "center" }}>{p.ad}</Text>
    </Pressable>
  );
}
export function SimgeDugme(p: { simge: Simge; ad: string; bas: () => void; renk?: keyof Renkler; pasif?: boolean }) {
  const t = useTema();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={p.ad} disabled={p.pasif} onPress={p.bas} hitSlop={6} style={({ pressed }) => ({ width: 44, height: 44, alignItems: "center", justifyContent: "center", borderRadius: 12, opacity: p.pasif ? 0.3 : pressed ? 0.5 : 1 })}>
      <Ionicons name={p.simge} size={22} color={t[p.renk ?? "yazi"] as string} />
    </Pressable>
  );
}
// Kişinin baş harfleri (listede göz hızlı bulsun diye)
export function BasHarf(p: { ad: string; boy?: number }) {
  const t = useTema();
  const b = p.boy ?? 40;
  const harf = p.ad.split(/\s+/).filter((x) => /^\p{L}/u.test(x)).map((x) => x[0].toLocaleUpperCase("tr-TR"));
  return (
    <View accessible={false} style={{ width: b, height: b, borderRadius: b / 2, backgroundColor: t.vurguZemin, alignItems: "center", justifyContent: "center" }}>
      {harf.length ? <Text allowFontScaling={false} style={{ color: t.vurgu, fontWeight: "700", fontSize: Math.round(b * 0.37) }}>{harf.length > 1 ? harf[0] + harf.at(-1) : harf[0]}</Text> : <Ionicons name="person" size={b * 0.45} color={t.vurgu} />}
    </View>
  );
}
// Listede dokunulabilir satır. sag: rozet ya da kendi düğmesi; rozetse yazısı rozetAdi ile okutulur.
export function Satir(p: { sol?: ReactNode; rozetAdi?: string; ad: string; alt?: string; deger?: string; simge?: Simge; bas?: () => void; son?: boolean; renk?: keyof Renkler; sag?: ReactNode }) {
  const t = useTema();
  return (
    <Pressable
      accessibilityRole={p.bas ? "button" : undefined}
      accessible={!!p.bas || !p.sag}
      accessibilityLabel={[p.ad, p.deger, p.alt, p.rozetAdi].filter(Boolean).join(", ")}
      disabled={!p.bas}
      onPress={p.bas}
      style={({ pressed }) => ({ minHeight: 54, paddingHorizontal: 16, paddingVertical: 10, flexDirection: "row", alignItems: "center", gap: 12, backgroundColor: pressed ? t.pasif : "transparent", borderBottomWidth: p.son ? 0 : 1, borderBottomColor: t.cizgi })}
    >
      {p.sol ?? (p.simge ? <Ionicons name={p.simge} size={21} color={t[p.renk ?? "vurgu"] as string} /> : null)}
      <View style={{ flex: 1, gap: 1 }}>
        <Yazi renk={p.renk} kalin={!!p.alt}>{p.ad}</Yazi>
        {p.alt ? <Yazi boy="kucuk" renk="soluk">{p.alt}</Yazi> : null}
      </View>
      {p.deger ? <Yazi renk="soluk" boy="kucuk">{p.deger}</Yazi> : null}
      {p.sag}
      {p.bas ? <Ionicons name="chevron-forward" size={18} color={t.girdi} /> : null}
    </Pressable>
  );
}

// ------------------------------------------------------------------ form
export function Girdi(p: TextInputProps & { ref?: Ref<ComponentRef<typeof TextInput>>; ad: string; aciklama?: string; hata?: string }) {
  const t = useTema();
  const [odak, setOdak] = useState(false);
  const { ad, aciklama, hata, style, ...girdi } = p;
  return (
    <View style={{ gap: 5 }}>
      <Yazi boy="kucuk" kalin>{ad}</Yazi>
      <TextInput
        accessibilityLabel={ad}
        placeholderTextColor={t.ipucu}
        maxFontSizeMultiplier={1.6}
        {...girdi}
        onFocus={(e) => { setOdak(true); p.onFocus?.(e); }}
        onBlur={(e) => { setOdak(false); p.onBlur?.(e); }}
        style={[{ minHeight: 48, borderRadius: 12, borderWidth: odak ? 2 : 1, borderColor: hata ? t.hata : odak ? t.vurgu : t.girdi, backgroundColor: t.kart, color: t.yazi, paddingHorizontal: 13, paddingVertical: 11, fontSize: 17, textAlignVertical: p.multiline ? "top" : "center" }, p.multiline && { minHeight: 96 }, style]}
      />
      {hata ? <Yazi boy="kucuk" renk="hata">{hata}</Yazi> : aciklama ? <Yazi boy="kucuk" renk="soluk">{aciklama}</Yazi> : null}
    </View>
  );
}
export function Anahtar(p: { ad: string; alt?: string; acik: boolean; degis: (v: boolean) => void; pasif?: boolean; son?: boolean }) {
  const t = useTema();
  return (
    <View style={{ paddingHorizontal: 16, paddingVertical: 11, minHeight: 54, flexDirection: "row", alignItems: "center", gap: 12, borderBottomWidth: p.son ? 0 : 1, borderBottomColor: t.cizgi }}>
      <View style={{ flex: 1 }}>
        <Yazi>{p.ad}</Yazi>
        {p.alt ? <Yazi boy="kucuk" renk="soluk">{p.alt}</Yazi> : null}
      </View>
      <Switch accessibilityLabel={p.ad} value={p.acik} disabled={p.pasif} onValueChange={p.degis} trackColor={{ true: t.iyi, false: t.pasif }} />
    </View>
  );
}
export function Onay(p: { metin: string; acik: boolean; degis: (v: boolean) => void }) {
  const t = useTema();
  return (
    <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: p.acik }} accessibilityLabel={p.metin} onPress={() => p.degis(!p.acik)} style={{ flexDirection: "row", gap: 11, paddingVertical: 8, minHeight: 44 }}>
      <Ionicons name={p.acik ? "checkbox" : "square-outline"} size={25} color={p.acik ? t.iyi : t.girdi} />
      <Yazi boy="kucuk" stil={{ flex: 1 }}>{p.metin}</Yazi>
    </Pressable>
  );
}
// Yan yana seçenekler (tek ya da çok seçim)
export function Secenekler<T extends string | number>(p: { liste: { deger: T; ad: string; alt?: string; pasif?: boolean }[]; secili: T | T[] | null; sec: (v: T) => void; kaydir?: boolean }) {
  const t = useTema();
  const icerik = p.liste.map((s) => {
    const on = Array.isArray(p.secili) ? p.secili.includes(s.deger) : p.secili === s.deger;
    return (
      <Pressable
        key={String(s.deger)}
        accessibilityRole="button"
        accessibilityState={{ selected: on, disabled: s.pasif }}
        accessibilityLabel={[s.ad, s.alt].filter(Boolean).join(", ")}
        disabled={s.pasif}
        onPress={() => { titre("secim"); p.sec(s.deger); }}
        style={{ minHeight: 44, minWidth: 44, justifyContent: "center", alignItems: "center", paddingHorizontal: 14, paddingVertical: 7, borderRadius: 22, borderWidth: 1, borderColor: on ? t.ana : t.cizgi, backgroundColor: on ? t.ana : t.kart, opacity: s.pasif ? 0.38 : 1 }}
      >
        <Text style={{ color: on ? t.anaYazi : t.yazi, fontSize: 15, fontWeight: "600" }}>{s.ad}</Text>
        {s.alt ? <Text style={{ color: on ? t.anaYazi : t.soluk, fontSize: 12 }}>{s.alt}</Text> : null}
      </Pressable>
    );
  });
  return p.kaydir ? (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }} keyboardShouldPersistTaps="handled">{icerik}</ScrollView>
  ) : (
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>{icerik}</View>
  );
}

// ------------------------------------------------------------------ durumlar
export function Rozet(p: { ad: string; tur?: "iyi" | "uyari" | "hata" | "notr" | "vurgu" }) {
  const t = useTema();
  const [z, y] = { iyi: [t.iyiZemin, t.iyi], uyari: [t.uyariZemin, t.uyari], hata: [t.hataZemin, t.hata], notr: [t.pasif, t.soluk], vurgu: [t.vurguZemin, t.vurgu] }[p.tur ?? "notr"];
  return (
    <View style={{ backgroundColor: z, paddingHorizontal: 9, paddingVertical: 3, borderRadius: 8, alignSelf: "flex-start" }}>
      <Text style={{ color: y, fontSize: 12, fontWeight: "600" }}>{p.ad}</Text>
    </View>
  );
}
export const Bos = (p: { simge: Simge; ad: string; alt?: string; children?: ReactNode }) => {
  const t = useTema();
  return (
    <View style={{ alignItems: "center", padding: 28, gap: 8 }}>
      <Ionicons name={p.simge} size={34} color={t.girdi} />
      <Yazi kalin stil={{ textAlign: "center" }}>{p.ad}</Yazi>
      {p.alt ? <Yazi boy="kucuk" renk="soluk" stil={{ textAlign: "center" }}>{p.alt}</Yazi> : null}
      {p.children}
    </View>
  );
};
export const Uyari = (p: { metin: string; tur?: "uyari" | "hata" | "iyi" | "vurgu"; children?: ReactNode }) => {
  const tur = p.tur ?? "uyari";
  return (
    <Kart renk={`${tur}Zemin` as keyof Renkler}>
      <Yazi boy="kucuk" renk={tur}>{p.metin}</Yazi>
      {p.children}
    </Kart>
  );
};
export const Yukleniyor = () => {
  const t = useTema();
  return <ActivityIndicator style={{ padding: 36 }} color={t.soluk} accessibilityLabel="Yükleniyor" />;
};
// Sorgu durumları tek yerde: yükleniyor, hata + tekrar dene. Eski veri varken hata üstte şerit olur.
export function Sorgu(p: { s: { isPending: boolean; isError: boolean; error: unknown; data: unknown; refetch: () => unknown }; children: ReactNode }) {
  if (p.s.data !== undefined) {
    return (
      <>
        {p.s.isError ? <Uyari metin={`Güncellenemedi, son bilinen hâli gösteriliyor. ${hataMesaji(p.s.error)}`}><Dugme ad="Tekrar dene" tur="ikincil" kucuk bas={() => void p.s.refetch()} /></Uyari> : null}
        {p.children}
      </>
    );
  }
  if (p.s.isError) return <Bos simge="cloud-offline-outline" ad="Yüklenemedi" alt={hataMesaji(p.s.error)}><Dugme ad="Tekrar dene" bas={() => void p.s.refetch()} /></Bos>;
  return <Yukleniyor />;
}

// ------------------------------------------------------------------ yardımcılar
export const hataMesaji = (e: unknown) => (e instanceof Error && e.name !== "TypeError" && e.message ? e.message : "Bir şeyler ters gitti. Birazdan tekrar dene.");
export function titre(tur: "iyi" | "hata" | "secim") {
  if (web) return;
  void (tur === "secim" ? Haptics.selectionAsync() : Haptics.notificationAsync(tur === "iyi" ? Haptics.NotificationFeedbackType.Success : Haptics.NotificationFeedbackType.Error)).catch(() => {});
}
export function bilgiVer(baslik: string, metin?: string) {
  if (web) window.alert([baslik, metin].filter(Boolean).join("\n\n"));
  else Alert.alert(baslik, metin);
}
export function sor(baslik: string, metin: string, tamam: string, tehlike = false): Promise<boolean> {
  if (web) return Promise.resolve(window.confirm(`${baslik}\n\n${metin}`));
  return new Promise((c) =>
    Alert.alert(baslik, metin, [{ text: "Vazgeç", style: "cancel", onPress: () => c(false) }, { text: tamam, style: tehlike ? "destructive" : "default", onPress: () => c(true) }], { onDismiss: () => c(false) }),
  );
}
// Saniyede (ya da verilen aralıkta) bir yenilenen şimdiki an.
export function useSimdi(aralik = 1000): number {
  const [an, setAn] = useState(() => Date.now());
  useEffect(() => {
    const z = setInterval(() => setAn(Date.now()), aralik);
    return () => clearInterval(z);
  }, [aralik]);
  return an;
}
