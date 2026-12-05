"use client";

// Kök düzen (layout) çöktüğünde: kendi <html>/<body>'sini çizer; global CSS yüklenmez, stil satır içidir.
export default function GlobalError({ retry, reset }: { error: unknown; retry?: () => void; reset?: () => void }) {
  return (
    <html lang="tr">
      <body
        style={{
          margin: 0,
          minHeight: "100vh",
          display: "grid",
          placeItems: "center",
          fontFamily: "system-ui, sans-serif",
          background: "#faf7f2",
          color: "#1c1917",
          padding: 24,
        }}
      >
        <title>Bir sorun çıktı</title>
        <main style={{ maxWidth: 460 }}>
          <h1 style={{ fontSize: 26, margin: "0 0 12px" }}>Bir sorun çıktı</h1>
          <p style={{ lineHeight: 1.6, margin: "0 0 20px" }}>
            Sayfa şu an yüklenemedi. İnternet bağlantını kontrol edip tekrar dene. Sorun sürerse randevu için salonu
            telefonla arayabilirsin.
          </p>
          <button
            type="button"
            onClick={() => (retry ? retry() : reset ? reset() : location.reload())}
            style={{ padding: "10px 18px", fontSize: 16, borderRadius: 8, border: "1px solid #1c1917", background: "#fff", cursor: "pointer" }}
          >
            Tekrar dene
          </button>{" "}
          {/* Bilerek tam sayfa yükleme: kök düzen çöktüğü için istemci yönlendirmesine güvenilmez. */}
          {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
          <a href="/" style={{ marginLeft: 12, color: "inherit" }}>
            Ana sayfaya dön
          </a>
        </main>
      </body>
    </html>
  );
}
