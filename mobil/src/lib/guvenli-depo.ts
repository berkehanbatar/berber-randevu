import { Platform } from "react-native";
import * as SecureStore from "expo-secure-store";

// Oturum jetonları iPhone anahtar zincirinde durur. Zincirdeki tek kayıt ~2 KB ile sınırlı olduğundan
// uzun değer parçalara bölünür. Web yalnız geliştirme önizlemesidir (oturum bellekte).
const PARCA = 1800;
const SECENEK: SecureStore.SecureStoreOptions = {
  keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY, // arka planda okunabilir, yedekle taşınmaz
};
const bellek = new Map<string, string>();
const web = Platform.OS === "web";

export const guvenliDepo = {
  async getItem(k: string): Promise<string | null> {
    if (web) return bellek.get(k) ?? null;
    const n = Number(await SecureStore.getItemAsync(`${k}.n`, SECENEK));
    if (!n) return null;
    const p = await Promise.all(Array.from({ length: n }, (_, i) => SecureStore.getItemAsync(`${k}.${i}`, SECENEK)));
    return p.some((x) => x === null) ? null : p.join("");
  },
  async setItem(k: string, v: string): Promise<void> {
    if (web) return void bellek.set(k, v);
    const eski = Number(await SecureStore.getItemAsync(`${k}.n`, SECENEK)) || 0;
    const n = Math.max(1, Math.ceil(v.length / PARCA));
    for (let i = 0; i < n; i++) await SecureStore.setItemAsync(`${k}.${i}`, v.slice(i * PARCA, (i + 1) * PARCA), SECENEK);
    await SecureStore.setItemAsync(`${k}.n`, String(n), SECENEK);
    for (let i = n; i < eski; i++) await SecureStore.deleteItemAsync(`${k}.${i}`, SECENEK);
  },
  async removeItem(k: string): Promise<void> {
    if (web) return void bellek.delete(k);
    const n = Number(await SecureStore.getItemAsync(`${k}.n`, SECENEK)) || 0;
    await SecureStore.deleteItemAsync(`${k}.n`, SECENEK);
    for (let i = 0; i < n; i++) await SecureStore.deleteItemAsync(`${k}.${i}`, SECENEK);
  },
};
