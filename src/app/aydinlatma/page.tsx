import Link from "next/link";
import { metin, AYDINLATMA_SURUMU } from "@/lib/metinler";

export const metadata = { title: metin.aydinlatma.baslik };

export default function Aydinlatma() {
  return (
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-4 p-6 pt-4">
      <Link
        href="/"
        className="-ml-1 inline-flex min-h-11 items-center self-start px-1 text-sm text-muted-foreground hover:text-foreground"
      >
        ← {metin.genel.anaSayfa}
      </Link>
      <h1>{metin.aydinlatma.baslik}</h1>
      {metin.aydinlatma.paragraflar.map((p) => {
        // "Saklama süresi: …" gibi başlıklı paragraflarda etiket kalın: metin taranabilir olsun.
        const i = p.indexOf(": ");
        const etiket = i > 0 && i <= 30 ? p.slice(0, i) : null;
        return (
          <p key={p} className="max-w-prose leading-relaxed">
            {etiket ? (
              <>
                <strong className="font-semibold">{etiket}:</strong>
                {p.slice(i + 1)}
              </>
            ) : (
              p
            )}
          </p>
        );
      })}
      <p className="text-xs text-muted-foreground">{AYDINLATMA_SURUMU}</p>
    </main>
  );
}
