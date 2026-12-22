import { HStack, Image, Spacer, Text, VStack } from "@expo/ui/swift-ui";
import { containerBackground, font, foregroundStyle, frame, lineLimit, minimumScaleFactor, monospacedDigit, multilineTextAlignment, widgetURL } from "@expo/ui/swift-ui/modifiers";
import { createWidget, type WidgetEnvironment } from "expo-widgets";

// Ana ekran ve kilit ekranı widget'ı. Müşteri adı yazılmaz (kilitli telefonda görünür).
export type WidgetVerisi = { bas: number; bit: number; hizmet: string; kuafor: string; kalan: number; sonraki: number; bos: boolean; girisYok: boolean };

function SiradakiRandevu(p: WidgetVerisi, ortam: WidgetEnvironment) {
  "widget";
  const koyu = ortam.colorScheme === "dark";
  const zemin = containerBackground(koyu ? "#12161b" : "#f6f6f3", "widget");
  const yazi = koyu ? "#ecebe6" : "#1a1f26";
  const soluk = koyu ? "#a6acb4" : "#565c65";
  const vurgu = koyu ? "#d4a24c" : "#9a6b1f";
  const simdi = new Date(ortam.date ?? Date.now()).getTime();
  const koltukta = !p.bos && p.bas <= simdi;
  const sayim = { lower: new Date(koltukta ? p.bas : Math.min(simdi, p.bas - 60000)), upper: new Date(koltukta ? p.bit : p.bas) };
  const url = widgetURL("kuaforpanel://");
  const bosMetin = p.girisYok ? "Giriş yap" : "Yaklaşan randevu yok";

  if (ortam.widgetFamily === "accessoryInline") {
    return p.bos ? <Text>{bosMetin}</Text> : <Text date={new Date(p.bas)} dateStyle="time" />;
  }
  if (ortam.widgetFamily === "accessoryCircular") {
    return (
      <VStack spacing={0} modifiers={[containerBackground("clear", "widget"), url]}>
        <Image systemName={koltukta ? "scissors" : "clock"} size={12} />
        {p.bos ? (
          <Text modifiers={[font({ size: 14, weight: "semibold" })]}>{"—"}</Text>
        ) : (
          <Text timerInterval={sayim} countsDown modifiers={[font({ size: 13, weight: "semibold" }), monospacedDigit(), multilineTextAlignment("center"), lineLimit(1), minimumScaleFactor(0.5)]} />
        )}
      </VStack>
    );
  }
  if (ortam.widgetFamily === "accessoryRectangular") {
    return (
      <VStack alignment="leading" spacing={1} modifiers={[containerBackground("clear", "widget"), frame({ maxWidth: 1000, alignment: "leading" }), url]}>
        <Text modifiers={[font({ textStyle: "caption", weight: "semibold" })]}>{p.bos ? "Kuaför Paneli" : koltukta ? "Koltukta" : "Sıradaki randevu"}</Text>
        {p.bos ? (
          <Text modifiers={[font({ textStyle: "footnote" })]}>{bosMetin}</Text>
        ) : (
          <Text timerInterval={sayim} countsDown modifiers={[font({ textStyle: "title3", weight: "bold" }), monospacedDigit(), lineLimit(1)]} />
        )}
        {p.bos ? null : <Text modifiers={[font({ textStyle: "caption" }), lineLimit(1)]}>{p.hizmet}</Text>}
      </VStack>
    );
  }
  const genis = ortam.widgetFamily === "systemMedium";
  return (
    <VStack alignment="leading" spacing={4} modifiers={[zemin, frame({ maxWidth: 1000, maxHeight: 1000, alignment: "topLeading" }), url]}>
      <HStack spacing={5}>
        <Image systemName={koltukta ? "scissors" : "clock.fill"} size={12} color={vurgu} />
        <Text modifiers={[font({ textStyle: "caption", weight: "semibold" }), foregroundStyle(vurgu)]}>{p.bos ? "Kuaför Paneli" : koltukta ? "Koltukta" : "Sıradaki"}</Text>
        <Spacer />
        {genis && !p.bos ? <Text modifiers={[font({ textStyle: "caption" }), foregroundStyle(soluk), lineLimit(1)]}>{p.kuafor}</Text> : null}
      </HStack>
      {p.bos ? (
        <Text modifiers={[font({ textStyle: "headline" }), foregroundStyle(yazi)]}>{bosMetin}</Text>
      ) : (
        <Text timerInterval={sayim} countsDown modifiers={[font({ size: genis ? 40 : 30, weight: "bold", design: "rounded" }), monospacedDigit(), foregroundStyle(yazi), lineLimit(1), minimumScaleFactor(0.5)]} />
      )}
      {p.bos ? null : (
        <HStack spacing={4}>
          <Text date={new Date(p.bas)} dateStyle="time" modifiers={[font({ textStyle: "subheadline", weight: "semibold" }), foregroundStyle(yazi)]} />
          <Text modifiers={[font({ textStyle: "subheadline" }), foregroundStyle(soluk), lineLimit(1)]}>{p.hizmet}</Text>
        </HStack>
      )}
      <Spacer />
      {p.bos ? null : (
        <Text modifiers={[font({ textStyle: "caption" }), foregroundStyle(soluk), lineLimit(1)]}>{p.kalan > 0 ? `Bugün ${p.kalan} randevu daha` : "Bugünün son randevusu"}</Text>
      )}
    </VStack>
  );
}

export default createWidget<WidgetVerisi>("SiradakiRandevu", SiradakiRandevu, {
  bas: 0, bit: 0, hizmet: "", kuafor: "", kalan: 0, sonraki: 0, bos: true, girisYok: true,
});
