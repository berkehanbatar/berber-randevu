import Link from "next/link";
import { ViewTransition } from "react";
import { BerberAvatar } from "@/components/berber-avatar";
import { OkIkonu } from "./ikonlar";
import "./salon.css";

// Pirinç halkalı avatar (vitrin + akış satırı ortak). Halka yalnız çerçeve; BerberAvatar aynı.
export function HalkaliAvatar({
  ad,
  yol,
  boyut,
  id,
}: {
  ad: string;
  yol: string | null | undefined;
  boyut: number;
  id?: string;
}) {
  const avatar = (
    <span data-berber-avatar={id} className="mk-halka">
      <BerberAvatar ad={ad} yol={yol} boyut={boyut} />
    </span>
  );
  // `berber-{id}`: salon kartı / akış listesi avatarı → akış seçim şeridi çipi morfu (plan §4).
  return id ? (
    <ViewTransition name={`berber-${id}`} share="avatar-morf" default="none">
      {avatar}
    </ViewTransition>
  ) : (
    avatar
  );
}

// Salon sayfası vitrin kartı (mobilde yatay kayar). Randevu vermeyen berber sönük ve bağlantısızdır.
export function BerberKarti({
  id,
  ad,
  unvan,
  yol,
  href,
  etiket,
  eylem,
}: {
  id: string;
  ad: string;
  unvan?: string | null;
  yol: string | null | undefined;
  href?: string; // yoksa bağlantısız
  etiket: string; // aria-label (ör. "Mert ile randevu al")
  eylem: string; // kart altı küçük yazı ("Randevu al")
}) {
  const icerik = (
    <>
      <HalkaliAvatar ad={ad} yol={yol} boyut={104} id={id} />
      <span className="mk-berber-ad">{ad}</span>
      {unvan && <span className="mk-berber-unvan mk-serif">{unvan}</span>}
      {href && (
        <span aria-hidden="true" className="mk-berber-eylem">
          {eylem}
          <OkIkonu />
        </span>
      )}
    </>
  );
  return href ? (
    <Link data-berber-karti data-berber-id={id} href={href} aria-label={etiket} className="mk-berber">
      {icerik}
    </Link>
  ) : (
    <div data-berber-karti data-berber-id={id} data-pasif="1" className="mk-berber">
      {icerik}
    </div>
  );
}
