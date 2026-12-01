import "./salon.css";

export type FiyatGrubu = {
  id: string | number;
  ad: string;
  satirlar: { id: string; ad: string; fiyat: string }[];
};

// Salon sayfasının salt okunur fiyat listesi: ad ……… fiyat (noktalı kılavuz). Kart kutusu yok.
// Akıştaki seçilebilir satırlar aynı sınıfları (mk-liste-*) kullanır.
export function FiyatListesi({ gruplar }: { gruplar: FiyatGrubu[] }) {
  return (
    <>
      {gruplar.map((g) => (
        <div key={g.id} data-fiyat-grup className="mk-liste-grup">
          <h3 className="mk-liste-baslik mk-serif">{g.ad}</h3>
          <ul className="mk-liste">
            {g.satirlar.map((s) => (
              <li key={s.id} data-satir className="mk-liste-satir">
                <span className="mk-liste-ad">{s.ad}</span>
                <span aria-hidden="true" className="mk-liste-nokta" />
                <span className="mk-liste-fiyat">{s.fiyat}</span>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </>
  );
}
