import { metin } from "@/lib/metinler";

export default function Home() {
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-2 p-6">
      <h1 className="text-2xl font-semibold">{metin.site.ad}</h1>
      <p className="text-muted-foreground">{metin.site.aciklama}</p>
    </main>
  );
}
