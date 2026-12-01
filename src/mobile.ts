import { Capacitor, SystemBars, SystemBarsStyle } from "@capacitor/core";
import { Clipboard } from "@capacitor/clipboard";
import { Directory, Filesystem } from "@capacitor/filesystem";
import { Preferences } from "@capacitor/preferences";
import { Share } from "@capacitor/share";

export const isNative = Capacitor.isNativePlatform();
export const isAndroid = Capacitor.getPlatform() === "android";
export const publicSiteUrl = "https://ttomar.online";

export function updateSystemTheme(theme: "light" | "dark") {
  if (!isNative) return;
  void SystemBars.setStyle({ style: theme === "dark" ? SystemBarsStyle.Dark : SystemBarsStyle.Light })
    .catch(error => { console.warn("Durum çubuğu teması değiştirilemedi.", error); });
}

// Keep the browser keys and hydrate the same synchronous cache before React starts.
const preferenceKeys = ["merak:saved", "merak:theme", "merak:last"];
const pendingWrites = new Map<string, Promise<void>>();

export async function restorePreferences() {
  if (!isNative) return;
  await Promise.all(preferenceKeys.map(async key => {
    try {
      const { value } = await Preferences.get({ key });
      if (value !== null) localStorage.setItem(key, value);
    } catch (error) {
      console.warn("Okuma tercihi yüklenemedi.", error);
    }
  }));
}

export function savePreference(key: string, value: string) {
  try { localStorage.setItem(key, value); }
  catch (error) { console.warn("Okuma tercihi önbelleğe yazılamadı.", error); }
  if (!isNative) return;
  // Serialize writes per key so a slower earlier save cannot overwrite a new one.
  const write = (pendingWrites.get(key) ?? Promise.resolve())
    .then(() => Preferences.set({ key, value }))
    .catch(error => { console.warn("Okuma tercihi kaydedilemedi.", error); });
  pendingWrites.set(key, write);
}

export async function copyText(text: string) {
  if (isNative) await Clipboard.write({ string: text });
  else await navigator.clipboard.writeText(text);
}

export async function shareNativeImage(blob: Blob, title: string, url?: string) {
  const data = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(",")[1]);
    reader.onerror = () => reject(new Error("Paylaşım görseli okunamadı."));
    reader.readAsDataURL(blob);
  });
  // Reuse a cache file rather than accumulating an image for every shared passage.
  const { uri } = await Filesystem.writeFile({ path: "tomar-pasaj.png", directory: Directory.Cache, data });
  await Share.share({ title, files: [uri], ...(url ? { url } : {}) });
}
