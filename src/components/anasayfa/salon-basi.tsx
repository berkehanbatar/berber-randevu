import { metin } from "@/lib/metinler";

// Salon bölümü başlığı: "Bir salon seç" + sağda serif sayaç. `sayi` yoksa sayaç gösterilmez
// (yükleniyor iskeletinde). Sunucu ve istemciden kullanılabilir (kancasız).
export function SalonBasi({ sayi }: { sayi?: number }) {
  return (
    <div className="as-salon-basi">
      <h2 tabIndex={-1} data-odak data-salon-baslik className="as-salon-baslik">
        {metin.liste.baslik}
      </h2>
      {sayi !== undefined ? (
        <p className="as-salon-sayac">
          <em data-salon-sayac data-hedef={sayi}>
            {metin.anasayfa.salonlar.sayac(sayi)}
          </em>
        </p>
      ) : null}
    </div>
  );
}
