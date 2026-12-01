import { BerberDiregi } from "./berber-diregi";

// Bölüm ayracı: kıl çizgi — yatık mini direk — kıl çizgi. Dekor.
export function Ayrac({ className }: { className?: string }) {
  return (
    <div data-ayrac aria-hidden="true" className={["as-ayrac", className].filter(Boolean).join(" ")}>
      <span className="as-ayrac-cizgi" />
      <span className="as-ayrac-direk">
        <BerberDiregi boyut="yatay" />
      </span>
      <span className="as-ayrac-cizgi" />
    </div>
  );
}
