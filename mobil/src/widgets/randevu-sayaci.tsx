import { HStack, Image, ProgressView, Spacer, Text, VStack } from "@expo/ui/swift-ui";
import {
  activityBackgroundTint, clipped, font, foregroundStyle, frame, labelsHidden, lineLimit, minimumScaleFactor, monospacedDigit, multilineTextAlignment, padding, tint,
} from "@expo/ui/swift-ui/modifiers";
import { createLiveActivity, type LiveActivityEnvironment } from "expo-widgets";
import type { CanliDurum } from "@/veri/tipler";

// Kilit ekranı ve Dynamic Island geri sayımı. Ad ("RandevuSayaci") sunucuyla ortaktır
// (supabase/functions/mobil-bildirim/icerik.ts ETKINLIK_ADI).
// 'widget' kodu ayrı çalışır: dışarıdaki sabit ve fonksiyonlar kullanılamaz, her şey içeride.
// Sayaç metni iOS tarafından işletilir; uygulama kapalıyken de saniye saniye akar.
function RandevuSayaci(p: CanliDurum, ortam: LiveActivityEnvironment) {
  "widget";
  const koltukta = p.faz === "koltukta";
  const vurgu = koltukta ? "#62c08b" : "#d4a24c";
  const soluk = "#a6acb4";
  const acik = "#ecebe6";
  const hedef = new Date(koltukta ? p.bit : p.bas);
  const sayim = { lower: new Date(koltukta ? p.bas : p.bas - 3 * 3600000), upper: hedef };
  const cubuk = { lower: new Date(koltukta ? p.bas : p.bas - 3600000), upper: hedef };
  // iOS süreli çubuğun altına geçen süreyi yazar; geri sayımla karışmasın diye gizlenir ve kırpılır.
  const cubukBicimi = [tint(vurgu), labelsHidden(), frame({ height: 5, alignment: "top" }), clipped()];
  const baslik = ortam.isStale ? "Güncelleniyor" : koltukta ? "Koltukta, bitişine" : "Sıradaki randevuya";
  const simge = koltukta ? "scissors" : "clock.fill";

  return {
    banner: (
      <VStack alignment="leading" spacing={8} modifiers={[padding({ all: 16 }), activityBackgroundTint("#12161b")]}>
        <HStack spacing={6}>
          <Image systemName={simge} size={13} color={vurgu} />
          <Text modifiers={[font({ textStyle: "footnote", weight: "semibold" }), foregroundStyle(vurgu)]}>{baslik}</Text>
          <Spacer />
          <Text modifiers={[font({ textStyle: "footnote" }), foregroundStyle(soluk), lineLimit(1)]}>{p.kuafor}</Text>
        </HStack>
        <HStack alignment="center" spacing={12}>
          <Text timerInterval={sayim} countsDown modifiers={[font({ size: 40, weight: "bold", design: "rounded" }), monospacedDigit(), foregroundStyle(acik), lineLimit(1), minimumScaleFactor(0.6)]} />
          <Spacer />
          <VStack alignment="trailing" spacing={2}>
            <Text date={new Date(p.bas)} dateStyle="time" modifiers={[font({ textStyle: "title3", weight: "semibold" }), foregroundStyle(acik)]} />
            <Text modifiers={[font({ textStyle: "footnote" }), foregroundStyle(soluk), lineLimit(1)]}>{p.hizmet}</Text>
          </VStack>
        </HStack>
        <ProgressView timerInterval={cubuk} countsDown={false} modifiers={cubukBicimi} />
        <HStack spacing={4}>
          {p.sonraki ? (
            <Text modifiers={[font({ textStyle: "caption" }), foregroundStyle(soluk)]}>{"Sonraki"}</Text>
          ) : (
            <Text modifiers={[font({ textStyle: "caption" }), foregroundStyle(soluk)]}>{"Bugünün son randevusu"}</Text>
          )}
          {p.sonraki ? (
            <Text date={new Date(p.sonraki)} dateStyle="time" modifiers={[font({ textStyle: "caption", weight: "semibold" }), foregroundStyle(acik)]} />
          ) : null}
          <Spacer />
          {p.kalan > 0 ? <Text modifiers={[font({ textStyle: "caption" }), foregroundStyle(soluk)]}>{`Bugün ${p.kalan} randevu daha`}</Text> : null}
        </HStack>
      </VStack>
    ),
    bannerSmall: (
      <VStack alignment="leading" spacing={2} modifiers={[padding({ all: 10 })]}>
        <Text modifiers={[font({ textStyle: "caption2", weight: "semibold" }), foregroundStyle(vurgu)]}>{baslik}</Text>
        <Text timerInterval={sayim} countsDown modifiers={[font({ textStyle: "title2", weight: "bold", design: "rounded" }), monospacedDigit(), lineLimit(1)]} />
        <Text modifiers={[font({ textStyle: "caption2" }), foregroundStyle(soluk), lineLimit(1)]}>{p.hizmet}</Text>
      </VStack>
    ),
    compactLeading: <Image systemName={simge} size={14} color={vurgu} />,
    compactTrailing: (
      <Text timerInterval={sayim} countsDown modifiers={[font({ size: 14, weight: "semibold" }), monospacedDigit(), foregroundStyle(vurgu), multilineTextAlignment("trailing"), lineLimit(1), minimumScaleFactor(0.7), frame({ width: 52, alignment: "trailing" })]} />
    ),
    minimal: (
      <Text timerInterval={sayim} countsDown modifiers={[font({ size: 11, weight: "semibold" }), monospacedDigit(), foregroundStyle(vurgu), multilineTextAlignment("center"), lineLimit(1), minimumScaleFactor(0.5)]} />
    ),
    expandedLeading: (
      <VStack alignment="leading" spacing={2} modifiers={[padding({ leading: 6 })]}>
        <Text modifiers={[font({ textStyle: "caption", weight: "semibold" }), foregroundStyle(vurgu)]}>{koltukta ? "Koltukta" : "Sıradaki"}</Text>
        <Text date={new Date(p.bas)} dateStyle="time" modifiers={[font({ textStyle: "title3", weight: "semibold" }), foregroundStyle(acik)]} />
      </VStack>
    ),
    expandedTrailing: (
      <Text timerInterval={sayim} countsDown modifiers={[font({ size: 28, weight: "bold", design: "rounded" }), monospacedDigit(), foregroundStyle(acik), multilineTextAlignment("trailing"), lineLimit(1), minimumScaleFactor(0.6), frame({ width: 110, alignment: "trailing" }), padding({ trailing: 6 })]} />
    ),
    expandedBottom: (
      <VStack alignment="leading" spacing={6} modifiers={[padding({ horizontal: 6, bottom: 4 })]}>
        <ProgressView timerInterval={cubuk} countsDown={false} modifiers={cubukBicimi} />
        <HStack>
          <Text modifiers={[font({ textStyle: "footnote" }), foregroundStyle(soluk), lineLimit(1)]}>{`${p.hizmet} · ${p.kuafor}`}</Text>
          <Spacer />
          {p.kalan > 0 ? <Text modifiers={[font({ textStyle: "footnote" }), foregroundStyle(soluk)]}>{`+${p.kalan} randevu`}</Text> : null}
        </HStack>
      </VStack>
    ),
  };
}

export default createLiveActivity<CanliDurum>("RandevuSayaci", RandevuSayaci);
