import type { MetadataRoute } from "next";
import { metin } from "@/lib/metinler";

// Telefonda "Ana ekrana ekle" ile uygulama gibi açılır (iPhone'da panel bildirimi için gerekli).
// public/sw.js yalnız panel anlık bildirimini gösterir; çevrimdışı önbellek yok. Renkler açık temanın zemin/ana rengi.
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: metin.site.ad,
    short_name: metin.site.ad,
    description: metin.site.aciklama,
    lang: "tr",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#f6f6f3",
    theme_color: "#1c2733",
    icons: [
      { src: "/ikon/ikon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/ikon/ikon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/ikon/ikon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
