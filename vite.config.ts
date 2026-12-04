import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig(({ mode, command }) => {
  const env = { ...loadEnv(mode, process.cwd(), "VITE_"), ...process.env };
  if (command === "build" && mode === "mobile") {
    if (!env.VITE_REVENUECAT_IOS_API_KEY?.startsWith("appl_") || !env.VITE_REVENUECAT_ANDROID_API_KEY?.startsWith("goog_")) {
      throw new Error("Mağaza derlemesi için iOS/Android RevenueCat anahtarlarını .env.mobile.local içine ekleyin. Test APK için npm run mobile:sync:test kullanın.");
    }
    for (const name of ["VITE_TERMS_URL", "VITE_PRIVACY_URL"]) {
      if (!env[name]?.startsWith("https://")) throw new Error(`${name}: mağaza sürümü için yayımlanmış HTTPS bağlantısı gerekli.`);
    }
  }
  return {
  plugins: [react()],
  publicDir: "src/public",
  server: {
    host: "127.0.0.1",
    proxy: {
      "/api": "http://127.0.0.1:3001",
    },
  },
  };
});
