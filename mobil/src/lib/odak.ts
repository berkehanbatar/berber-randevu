import { focusManager } from "@tanstack/react-query";
import { AppState, Platform } from "react-native";

// Uygulama öne gelince sorgular kendiliğinden tazelenir (arka planda durur).
let kuruldu = false;
export default function odakBagla() {
  if (kuruldu || Platform.OS === "web") return;
  kuruldu = true;
  AppState.addEventListener("change", (d) => focusManager.setFocused(d === "active"));
}
