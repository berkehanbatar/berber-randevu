import Link from "next/link";
import { metin } from "@/lib/metinler";
import { MarkaKok } from "@/components/marka/marka-kok";
import "@/components/marka/aydinlatma.css";

// Kök 404: eşleşmeyen adresler ve notFound() çağrıları (ör. var olmayan salon) buraya düşer.
// Varsayılan İngilizce sayfanın yerini alır; aydınlatma sayfasının sade düzenini paylaşır.
export const metadata = { title: metin.bulunamadi.baslik };

export default function BulunamadiSayfasi() {
  return (
    <MarkaKok sayfa="aydinlatma" className="mk-ayd flex w-full flex-1 flex-col">
      <article className="mk-ayd-sutun">
        <h1 className="mk-baslik mk-ayd-baslik">{metin.bulunamadi.baslik}</h1>
        <p className="mk-ayd-p">{metin.bulunamadi.aciklama}</p>
        <Link href="/" className="mk-geri self-start">
          ← {metin.bulunamadi.salonlara}
        </Link>
      </article>
    </MarkaKok>
  );
}
