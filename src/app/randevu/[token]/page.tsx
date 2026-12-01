import Link from "next/link";
import { Suspense } from "react";
import { metin } from "@/lib/metinler";
import { randevuDetayGetir } from "@/lib/veri";
import { simdiMs } from "@/lib/zaman";
import { RandevuYonet } from "./randevu-yonet";
import { RandevuUnut } from "./randevu-unut";

export const metadata = { title: metin.yonet.baslik, robots: { index: false, follow: false } };

async function Icerik({
  params,
  searchParams,
}: {
  params: Promise<{ token: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [{ token }, sp] = await Promise.all([params, searchParams]);
  const d = await randevuDetayGetir(token);
  if (!d) {
    return (
      <>
        <RandevuUnut jeton={token} />
        <p>{metin.yonet.bulunamadi}</p>
      </>
    );
  }
  return (
    <RandevuYonet
      jeton={token}
      detay={d}
      simdi={simdiMs()}
      bildirim={sp.yeni ? "yeni" : sp.degisti ? "degisti" : null}
    />
  );
}

export default function RandevuYonetSayfasi({ params, searchParams }: PageProps<"/randevu/[token]">) {
  return (
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-5 p-6 pt-4">
      <Link href="/" className="-ml-1 inline-flex min-h-11 items-center self-start px-1 text-sm text-muted-foreground hover:text-foreground">
        ← {metin.genel.anaSayfa}
      </Link>
      <Suspense fallback={<p className="text-muted-foreground">{metin.genel.yukleniyor}</p>}>
        <Icerik params={params} searchParams={searchParams} />
      </Suspense>
    </main>
  );
}
