import Ionicons from "@expo/vector-icons/Ionicons";
import { useEffect } from "react";
import { AccessibilityInfo, Pressable, Text } from "react-native";
import Animated, { FadeInDown, FadeOutDown, ReduceMotion } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { seritKapat, useSerit } from "@/lib/serit";
import { useTema } from "@/tema";

export function SeritAlani() {
  const s = useSerit();
  const t = useTema();
  const alt = useSafeAreaInsets().bottom;
  useEffect(() => {
    if (s) AccessibilityInfo.announceForAccessibility(s.metin);
  }, [s]);
  if (!s) return null;
  return (
    <Animated.View
      key={s.no}
      entering={FadeInDown.duration(200).reduceMotion(ReduceMotion.System)}
      exiting={FadeOutDown.duration(150).reduceMotion(ReduceMotion.System)}
      style={{ position: "absolute", left: 16, right: 16, bottom: alt + 72, maxWidth: 480, marginHorizontal: "auto", minHeight: 52, borderRadius: 14, borderCurve: "continuous", backgroundColor: t.ana, flexDirection: "row", alignItems: "center", gap: 10, paddingLeft: 14, paddingRight: 6, boxShadow: "0 6px 20px rgba(0, 0, 0, 0.22)" }}
    >
      <Ionicons name="checkmark-circle" size={20} color={t.anaYazi} />
      <Text maxFontSizeMultiplier={1.5} style={{ flex: 1, color: t.anaYazi, fontSize: 15, fontWeight: "600", paddingVertical: 12 }}>{s.metin}</Text>
      {s.eylem ? (
        <Pressable accessibilityRole="button" onPress={() => { const b = s.eylem!.bas; seritKapat(); b(); }} style={({ pressed }) => ({ minHeight: 44, justifyContent: "center", paddingHorizontal: 12, opacity: pressed ? 0.6 : 1 })}>
          <Text maxFontSizeMultiplier={1.5} style={{ color: t.anaYazi, fontSize: 15, fontWeight: "700", textDecorationLine: "underline" }}>{s.eylem.ad}</Text>
        </Pressable>
      ) : null}
    </Animated.View>
  );
}
