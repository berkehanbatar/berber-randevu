import { Linking } from "react-native";
import { bilgiVer } from "@/bilesen/ui";
import { telefonGoster } from "@/site";
import { whatsappAdresi } from "./mesaj";

const ac = (url: string, olmazsa: string) => void Linking.openURL(url).catch(() => bilgiVer("Açılamadı", olmazsa));
export const ara = (tel: string) => ac(`tel:${tel}`, `Numara: ${telefonGoster(tel)}`);
// Cep numarasıysa WhatsApp, değilse SMS. Mesajı kişi kendisi görüp gönderir.
export function mesajYaz(tel: string, metin: string) {
  const w = whatsappAdresi(tel, metin);
  ac(w ?? `sms:${tel}&body=${encodeURIComponent(metin)}`, "WhatsApp yüklü olmayabilir.");
}
export const smsYaz = (tel: string, metin: string) => ac(`sms:${tel}&body=${encodeURIComponent(metin)}`, "Mesajlar açılamadı.");
