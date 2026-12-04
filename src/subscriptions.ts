import { useCallback, useEffect, useRef, useState } from "react";
import { Capacitor } from "@capacitor/core";
import { App as NativeApp } from "@capacitor/app";
import { AppLauncher } from "@capacitor/app-launcher";
import { Purchases, LOG_LEVEL, type CustomerInfo, type PurchasesOfferings } from "@revenuecat/purchases-capacitor";
import { membershipFrom, plansFrom, purchaseError, storeManagementUrl, type SubscriptionPlan } from "./subscription-model";

const platform = Capacitor.getPlatform();
export const subscriptionEnabled = Capacitor.isNativePlatform() && import.meta.env.VITE_REVENUECAT_ENABLED === "true";
export const testStore = import.meta.env.MODE === "mobile-test";
export const entitlementId = import.meta.env.VITE_REVENUECAT_ENTITLEMENT_ID || "ttomar_pro";
const apiKey: string = testStore ? import.meta.env.VITE_REVENUECAT_TEST_API_KEY || ""
  : platform === "ios" ? import.meta.env.VITE_REVENUECAT_IOS_API_KEY || "" : import.meta.env.VITE_REVENUECAT_ANDROID_API_KEY || "";
let configuration: Promise<void> | undefined;

async function configure() {
  if (!configuration) {
    configuration = (async () => {
      if (!apiKey || (!testStore && apiKey.startsWith("test_"))) throw new Error("Üyelik bağlantısı henüz hazır değil.");
      await Purchases.setLogLevel({ level: testStore ? LOG_LEVEL.DEBUG : LOG_LEVEL.WARN });
      // React StrictMode and returning from the store must not reset the anonymous customer.
      if (!(await Purchases.isConfigured()).isConfigured) await Purchases.configure({ apiKey });
    })().catch(error => { configuration = undefined; throw error; });
  }
  await configuration;
}

export function useSubscription() {
  const [customer, setCustomer] = useState<CustomerInfo | null>(null);
  const [plans, setPlans] = useState<SubscriptionPlan[]>([]);
  const [loading, setLoading] = useState(subscriptionEnabled);
  const [plansLoading, setPlansLoading] = useState(subscriptionEnabled);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const alive = useRef(true);
  const action = useRef(false);
  const refreshPending = useRef<Promise<void> | null>(null);
  const membership = membershipFrom(customer, entitlementId);

  const refresh = useCallback((force = false) => {
    if (!subscriptionEnabled) return Promise.resolve();
    if (refreshPending.current) return refreshPending.current;
    const pending = (async () => {
      try {
        await configure();
        if (force) await Purchases.invalidateCustomerInfoCache();
        const { customerInfo } = await Purchases.getCustomerInfo();
        if (alive.current) { setCustomer(customerInfo); setError(""); }
      } catch {
        if (alive.current) setError("Üyelik bilgisi alınamadı. İnternetini kontrol edip yeniden dene.");
      } finally { if (alive.current) setLoading(false); }
    })();
    refreshPending.current = pending;
    void pending.finally(() => { if (refreshPending.current === pending) refreshPending.current = null; });
    return pending;
  }, []);

  const loadPlans = useCallback(async () => {
    if (!subscriptionEnabled) return;
    if (alive.current) setPlansLoading(true);
    try {
      await configure();
      const offerings: PurchasesOfferings = await Purchases.getOfferings();
      let eligibility: Record<string, number> = {};
      if (platform === "ios" && !testStore) {
        const results = await Purchases.checkTrialOrIntroductoryPriceEligibility({ productIdentifiers: (offerings.current?.availablePackages ?? []).map(p => p.product.identifier) }).catch(() => ({}));
        eligibility = Object.fromEntries(Object.entries(results).map(([id, value]) => [id, value.status]));
      }
      if (alive.current) {
        const available = plansFrom(offerings, platform, eligibility);
        setPlans(available);
        if (!available.length) setError("Abonelik paketleri şu anda hazır değil. Biraz sonra yeniden dene.");
      }
    } catch { if (alive.current) setError("Paketler yüklenemedi. Bağlantını kontrol edip yeniden dene."); }
    finally { if (alive.current) setPlansLoading(false); }
  }, []);

  useEffect(() => {
    alive.current = true;
    if (!subscriptionEnabled) return;
    void refresh().then(loadPlans);
    const updated = configure().then(() => Purchases.addCustomerInfoUpdateListener(info => { if (alive.current) setCustomer(info); }));
    const resumed = NativeApp.addListener("appStateChange", ({ isActive }) => { if (isActive) void refresh(true).then(loadPlans); });
    return () => {
      alive.current = false;
      void updated.then(id => Purchases.removeCustomerInfoUpdateListener({ listenerToRemove: id })).catch(() => {});
      void resumed.then(handle => handle.remove()).catch(() => {});
    };
  }, [refresh, loadPlans]);

  useEffect(() => {
    if (!subscriptionEnabled || !customer) return;
    const timer = window.setInterval(() => { void refresh(true); }, 5 * 60_000);
    const expiry = membership.entitlement?.expirationDate ? Date.parse(membership.entitlement.expirationDate) : NaN;
    const untilExpiry = expiry - Date.now();
    const expiryTimer = untilExpiry > 0 && untilExpiry < 2_147_000_000 ? window.setTimeout(() => { void refresh(true); }, untilExpiry + 1500) : undefined;
    return () => { clearInterval(timer); clearTimeout(expiryTimer); };
  }, [customer, membership.entitlement?.expirationDate, refresh]);

  async function perform(operation: () => Promise<void>, requiresSdk = true) {
    if (action.current) return;
    action.current = true; setBusy(true); setError(""); setMessage("");
    try { if (requiresSdk) await configure(); await operation(); }
    catch (cause) { const text = purchaseError(cause); if (text && alive.current) setError(text); }
    finally { action.current = false; if (alive.current) setBusy(false); }
  }

  const purchase = (plan: SubscriptionPlan) => perform(async () => {
    const result = await Purchases.purchasePackage({ aPackage: plan.package });
    if (!alive.current) return;
    setCustomer(result.customerInfo);
    if (!membershipFrom(result.customerInfo, entitlementId).access) setError("Satın alma alındı ancak okuma erişimi henüz doğrulanamadı. Yeniden kontrol et veya satın alımlarını geri yükle.");
  });
  const restore = () => perform(async () => {
    const { customerInfo } = await Purchases.restorePurchases();
    if (!alive.current) return;
    setCustomer(customerInfo);
    setMessage(membershipFrom(customerInfo, entitlementId).access ? "Üyeliğin geri yüklendi." : "Bu hesapta etkin bir Tomar üyeliği bulunamadı.");
  });
  const manage = () => perform(async () => {
    const result = await AppLauncher.openUrl({ url: storeManagementUrl(platform, customer, membership.entitlement) });
    if (!result.completed) setError("Mağaza açılamadı. Cihazındaki abonelik ayarlarından üyeliğini yönetebilirsin.");
  }, false);
  const retry = () => perform(async () => { await refresh(true); await loadPlans(); });
  return { customer, membership, plans, loading: loading || plansLoading, busy, error, message, purchase, restore, manage, retry };
}
