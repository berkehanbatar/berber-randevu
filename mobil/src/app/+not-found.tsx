import { useRouter } from "expo-router";
import { Bos, Dugme, Ekran } from "@/bilesen/ui";

export default function Bulunamadi() {
  const r = useRouter();
  return (
    <Ekran>
      <Bos simge="help-circle-outline" ad="Bu sayfa yok"><Dugme ad="Ana sayfaya dön" bas={() => r.replace("/")} /></Bos>
    </Ekran>
  );
}
