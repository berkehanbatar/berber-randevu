import Ionicons from "@expo/vector-icons/Ionicons";
import { Tabs } from "expo-router/js-tabs";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { usePanel } from "@/oturum";
import { useTema } from "@/tema";
import type { Simge } from "@/bilesen/ui";

export default function Sekmeler() {
  const t = useTema();
  const { salon } = usePanel();
  const alt = useSafeAreaInsets().bottom;
  const s = (ad: Simge, dolu: Simge) =>
    function SekmeSimgesi({ color, focused, size }: { color: unknown; focused: boolean; size: number }) {
      return <Ionicons name={focused ? dolu : ad} size={size} color={color as string} />;
    };
  return (
    <Tabs
      screenOptions={{
        tabBarActiveTintColor: t.vurgu, tabBarInactiveTintColor: t.soluk, tabBarStyle: { backgroundColor: t.kart, borderTopColor: t.cizgi, height: 60 + alt, paddingBottom: alt + 4 },
        headerStyle: { backgroundColor: t.zemin }, headerTitleStyle: { color: t.yazi }, headerShadowVisible: false, sceneStyle: { backgroundColor: t.zemin },
      }}
    >
      <Tabs.Screen name="index" options={{ title: "Ana sayfa", headerTitle: salon.name, tabBarIcon: s("home-outline", "home") }} />
      <Tabs.Screen name="takvim" options={{ title: "Takvim", tabBarIcon: s("calendar-outline", "calendar") }} />
      <Tabs.Screen name="musteriler" options={{ title: "Müşteriler", tabBarIcon: s("people-outline", "people") }} />
      <Tabs.Screen name="rapor" options={{ title: "Rapor", tabBarIcon: s("stats-chart-outline", "stats-chart") }} />
      <Tabs.Screen name="diger" options={{ title: "Diğer", tabBarIcon: s("ellipsis-horizontal-circle-outline", "ellipsis-horizontal-circle") }} />
    </Tabs>
  );
}
