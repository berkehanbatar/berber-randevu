import type { CSSProperties } from "react";
import { metin } from "@/lib/metinler";

// Oturumda bir kez açılış perdesi (Tur 1b §3.1). Script yalnız ilk HTML yüklemesinde çalışır;
// --giris-t0 oturum boyunca kalır (hareket.tsx unmount'ta siler).
// Direk burada YOK: girişteki direk açılışta ekran ortasına taşınmış halde başlar (hareket.css).
// JS yoksa ya da hata olursa perde hiç görünmez (.as-acilis varsayılan display:none).
// Zamanlama (hareket.css --ak: 2s): lamba titrer + şerit hızlı döner (0–2 sn), kepenk ve direk
// yerine kayışı 2–2,6 sn, perde 2,9 sn'de kalkar. Dokunma/tık/tuş/tekerlek açılışı atlar; o anda
// --giris-t0 geçen süreye çekilir (giriş koreografisi beklemeden başlar). data-acilis-oturum
// sayfa ömrünce kalır: başlık harfleri perde altında zaten boyalı durur (LCP), yeniden yükselmez.
// Yenilemede (F5) sayfa yeni açılmış gibi davranır: kaydırma en üstten başlar, perde yeniden oynar.
// scrollRestoration kayıt başına saklanır; yenileme anında ayarlamak geç kalır, o yüzden her
// açılışta 'manual' yapılır. Site içi geri/ileri kaydırmayı yönlendirici kendisi geri yükler.
const ACILIS_BETIGI = `try{var d=document.documentElement;history.scrollRestoration='manual';
var n=performance.getEntriesByType('navigation')[0];
if(n&&n.type==='reload'){sessionStorage.removeItem('as-acilis');
var u=function(){scrollTo(0,0)};u();addEventListener('DOMContentLoaded',u);addEventListener('load',u);}
if(!matchMedia('(prefers-reduced-motion: reduce)').matches&&!sessionStorage.getItem('as-acilis')){
sessionStorage.setItem('as-acilis','1');
var t=performance.now(),o=['pointerdown','keydown','wheel','touchstart'],b=function(){
if(!d.hasAttribute('data-acilis'))return;d.removeAttribute('data-acilis');
var g=(performance.now()-t)/1000;if(g<2.3)d.style.setProperty('--giris-t0',g.toFixed(2)+'s');
o.forEach(function(e){removeEventListener(e,b,true)})};
d.setAttribute('data-acilis','');d.setAttribute('data-acilis-oturum','');d.style.setProperty('--giris-t0','2.3s');
o.forEach(function(e){addEventListener(e,b,{capture:true,passive:true})});
setTimeout(b,2950);
}}catch(e){}`;

const CITALAR = [0, 1, 2, 3, 4, 5, 6, 7, 8] as const;

export function Acilis() {
  const ad = metin.site.ad;
  return (
    <>
      <script dangerouslySetInnerHTML={{ __html: ACILIS_BETIGI }} />
      <div data-acilis-perde className="as-acilis" aria-hidden="true">
        {CITALAR.map((i) => (
          <span key={i} data-acilis-cita className="as-cita" style={{ "--i": i } as CSSProperties} />
        ))}
        <p data-acilis-ad className="as-acilis-ad">
          {[...ad].map((h, i) =>
            h === " " ? (
              <span key={i} className="as-acilis-bosluk" />
            ) : (
              <span key={i} className="as-acilis-kutu">
                <span data-acilis-harf className="as-acilis-harf" style={{ "--i": i } as CSSProperties}>
                  {h}
                </span>
              </span>
            ),
          )}
        </p>
      </div>
    </>
  );
}
