import Link from "next/link";
import { metin, AYDINLATMA_SURUMU } from "@/lib/metinler";

export const metadata = { title: metin.aydinlatma.baslik };

export default function Aydinlatma() {
  return (
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-4 p-6">
      <Link href="/" className="text-sm text-muted-foreground hover:underline">
        ← {metin.genel.anaSayfa}
      </Link>
      <h1 className="text-2xl font-semibold">{metin.aydinlatma.baslik}</h1>
      {metin.aydinlatma.paragraflar.map((p) => (
        <p key={p} className="leading-relaxed">
          {p}
        </p>
      ))}
      <p className="text-xs text-muted-foreground">{AYDINLATMA_SURUMU}</p>
    </main>
  );
}
