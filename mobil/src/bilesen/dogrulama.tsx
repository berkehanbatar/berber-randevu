import { Modal, Platform, View } from "react-native";
import { WebView } from "react-native-webview";
import { SITE } from "@/veri/supabase";
import { useTema } from "@/tema";
import { Dugme, Yazi } from "./ui";

// Cloudflare Turnstile: giriş denemelerini robotlara kapatır (web girişiyle aynı anahtar). Yalnız
// Cloudflare'ın sayfası ve bu satır içi HTML yüklenir; başka adrese gidiş engellenir.
const ANAHTAR = process.env.EXPO_PUBLIC_TURNSTILE_ANAHTARI ?? "0x4AAAAAAGczdK-F4n5_eSk3";
// eylem: sunucu, jetonun bu form için çözüldüğünü denetler (src/lib/turnstile.ts).
const sayfa = (koyu: boolean, eylem?: string) => `<!doctype html><html lang="tr"><head><meta name="viewport" content="width=device-width,initial-scale=1">
<style>body{margin:0;display:flex;justify-content:center;align-items:center;min-height:100vh;background:transparent}</style>
<script src="https://challenges.cloudflare.com/turnstile/v0/api.js?onload=basla&render=explicit" async defer onerror="gonder({hata:1})"></script></head>
<body><div id="k"></div><script>
function gonder(m){window.ReactNativeWebView.postMessage(JSON.stringify(m))}
function basla(){turnstile.render("#k",{sitekey:${JSON.stringify(ANAHTAR)},${eylem ? `action:${JSON.stringify(eylem)},` : ""}language:"tr",theme:"${koyu ? "dark" : "light"}",callback:function(t){gonder({jeton:t})},"error-callback":function(){gonder({hata:1});return true}})}
</script></body></html>`;

export function Dogrulama(p: { acik: boolean; eylem?: "kayit"; bitti: (jeton: string) => void; vazgec: () => void; hata: () => void }) {
  const t = useTema();
  return (
    <Modal visible={p.acik} transparent animationType="fade" onRequestClose={p.vazgec}>
      <View style={{ flex: 1, backgroundColor: "rgba(0,0,0,0.5)", justifyContent: "center", padding: 20 }}>
        <View style={{ backgroundColor: t.kart, borderRadius: 18, padding: 16, gap: 10, maxWidth: 420, width: "100%", alignSelf: "center" }}>
          <Yazi kalin>Güvenlik doğrulaması</Yazi>
          <View style={{ height: 90 }}>
            {Platform.OS === "web" ? <Yazi boy="kucuk">Bu işlem yalnız telefonda çalışır; önizlemede demoyu kullan.</Yazi> : (
              <WebView
                source={{ html: sayfa(t.koyu, p.eylem), baseUrl: SITE }}
                originWhitelist={["https://*", "about:*"]}
                onShouldStartLoadWithRequest={(r) => r.url.startsWith("https://challenges.cloudflare.com/") || r.url.startsWith("about:") || r.url.replace(/\/$/, "") === SITE}
                onMessage={(e) => {
                  try {
                    const m = JSON.parse(e.nativeEvent.data) as { jeton?: unknown };
                    if (typeof m.jeton === "string") p.bitti(m.jeton);
                    else p.hata();
                  } catch {
                    p.hata();
                  }
                }}
                onError={p.hata}
                style={{ backgroundColor: "transparent" }}
                scrollEnabled={false}
                incognito
              />
            )}
          </View>
          <Dugme ad="Vazgeç" tur="sade" kucuk bas={p.vazgec} />
        </View>
      </View>
    </Modal>
  );
}
