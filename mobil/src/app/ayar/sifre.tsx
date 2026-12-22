import { useRouter } from "expo-router";
import { SifreFormu } from "@/bilesen/sifre-formu";
import { Ekran } from "@/bilesen/ui";

export default function Sifre() {
  const r = useRouter();
  return <Ekran><SifreFormu bitti={() => r.back()} /></Ekran>;
}
