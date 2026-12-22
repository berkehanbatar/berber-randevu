import { ImageManipulator, SaveFormat } from "expo-image-manipulator";
import * as ImagePicker from "expo-image-picker";
import type { Dosya } from "@/veri/tipler";

// Fotoğraf seç, küçült, JPEG olarak yeniden kodla (konum gibi ek bilgiler böylece silinir).
// Boyut sınırı aşılırsa kalite kademeli düşürülür.
export async function fotoSec(p: { kare: boolean; enCok: number; bayt: number }): Promise<Dosya | null> {
  const s = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], allowsEditing: p.kare, aspect: [1, 1], quality: 1, exif: false });
  const g = s.canceled ? undefined : s.assets[0];
  if (!g) return null;
  const c = ImageManipulator.manipulate(g.uri);
  if (p.kare) {
    const k = Math.min(g.width, g.height);
    c.crop({ originX: Math.floor((g.width - k) / 2), originY: Math.floor((g.height - k) / 2), width: k, height: k }).resize({ width: Math.min(k, p.enCok), height: Math.min(k, p.enCok) });
  } else if (Math.max(g.width, g.height) > p.enCok) c.resize(g.width >= g.height ? { width: p.enCok } : { height: p.enCok });
  const r = await c.renderAsync();
  for (const kalite of [0.85, 0.7, 0.55, 0.4]) {
    const o = await r.saveAsync({ format: SaveFormat.JPEG, compress: kalite, base64: true });
    const ham = atob(o.base64!.replace(/^data:[^,]*,/, ""));
    if (ham.length > p.bayt) continue;
    return { uri: o.uri, baytlar: Uint8Array.from(ham, (x) => x.charCodeAt(0)).buffer as ArrayBuffer };
  }
  throw new Error("Fotoğraf çok büyük. Başka bir fotoğraf dene.");
}
