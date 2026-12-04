import { useEffect, useRef, useState, type ReactNode } from "react";
import { App as NativeApp } from "@capacitor/app";
import { AppLauncher } from "@capacitor/app-launcher";
import { isAndroid, savePreference, updateSystemTheme } from "./mobile";
import { subscriptionEnabled, testStore, useSubscription } from "./subscriptions";
import "./membership.css";

function formattedDate(value: string | null | undefined) {
  if (!value || !Number.isFinite(Date.parse(value))) return "Mağazada görüntüle";
  return new Intl.DateTimeFormat("tr-TR", { day: "numeric", month: "long", year: "numeric" }).format(new Date(value));
}

export default function Membership({ children }: { children: ReactNode }) {
  const subscription = useSubscription();
  const { membership, plans, loading, busy, error, message } = subscription;
  const [selectedId, setSelectedId] = useState("");
  const [policy, setPolicy] = useState<"terms" | "privacy">("terms");
  const accountRef = useRef<HTMLDialogElement>(null);
  const policyRef = useRef<HTMLDialogElement>(null);
  const selected = plans.find(plan => plan.id === selectedId) ?? plans[0];
  const blocked = subscriptionEnabled && !membership.access;
  const entitlement = membership.entitlement;
  const currentPlan = plans.find(plan => plan.package.product.identifier === entitlement?.productIdentifier);

  useEffect(() => {
    if (!blocked || !isAndroid) return;
    const listener = NativeApp.addListener("backButton", () => {
      if (policyRef.current?.open) policyRef.current.close();
      else if (!busy) void NativeApp.minimizeApp();
    });
    return () => { void listener.then(handle => handle.remove()); };
  }, [blocked, busy]);

  function toggleTheme() {
    const theme = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
    document.documentElement.dataset.theme = theme;
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", theme === "dark" ? "#222b26" : "#fbfaf7");
    savePreference("merak:theme", theme);
    updateSystemTheme(theme);
  }

  async function openPolicy(kind: "terms" | "privacy") {
    const url = kind === "terms" ? import.meta.env.VITE_TERMS_URL : import.meta.env.VITE_PRIVACY_URL;
    if (url) {
      await AppLauncher.openUrl({ url }).catch(() => {});
    } else {
      setPolicy(kind);
      policyRef.current?.showModal();
    }
  }

  if (!subscriptionEnabled) return children;
  return <>
    {blocked ? <main className="membership-page" aria-label="Tomar üyeliği">
      <div className="membership-card">
        <header className="membership-header"><span className="membership-wordmark">tomar</span><button type="button" className="membership-round" onClick={toggleTheme} aria-label="Temayı değiştir"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true"><path d="M20 14.4A8 8 0 0 1 9.6 4 8 8 0 1 0 20 14.4Z" /></svg></button></header>
        <div className="membership-intro">
          {testStore && <span className="membership-test">Test sürümü · Gerçek ödeme alınmaz</span>}
          <h1>{membership.status === "expired" ? <>Kaldığın yerden<br />devam et.</> : <>Okumaya<br />yer aç.</>}</h1>
          <p>Kitaplardan seçilmiş pasajlar.<br />Her gün, yeni satırlar.</p>
        </div>
        <div className="membership-purchase">
          {loading ? <p className="membership-status" role="status">Üyeliğin kontrol ediliyor…</p>
            : plans.length > 0 ? <>
              <div className="membership-plans" role="radiogroup" aria-label="Abonelik paketi">
                {plans.map(plan => <button key={plan.id} type="button" role="radio" aria-checked={plan.id === selected?.id} disabled={busy} className="membership-plan" onClick={() => setSelectedId(plan.id)}>
                  <span className="membership-radio" aria-hidden="true" /><span className="membership-plan-name">{plan.title}</span><span className="membership-price">{plan.price}<small> / {plan.period}</small></span>
                </button>)}
              </div>
              <button type="button" className="primary-button membership-cta" disabled={busy || !selected} onClick={() => { if (selected) void subscription.purchase(selected); }}>{busy ? "İşlem sürüyor…" : selected?.trial ? `${selected.trial} ücretsiz dene` : "Devam et"}<span aria-hidden="true">↗</span></button>
              <p className="membership-disclosure">{selected?.trial ? `${selected.trial} ücretsiz, ardından ` : ""}{selected?.price} / {selected?.period}. Abonelik iptal edilmedikçe otomatik yenilenir. {isAndroid ? "Google Play" : "App Store"} abonelik ayarlarından iptal edebilirsin.</p>
            </> : <p className="membership-status">Paketler şu anda görüntülenemiyor.</p>}
          {error && <p className="membership-error" role="alert">{error}</p>}
          {message && <p className="membership-status" role="status">{message}</p>}
          {!loading && (error || !plans.length) && <button type="button" className="membership-link membership-retry" disabled={busy} onClick={() => void subscription.retry()}>Yeniden kontrol et</button>}
          {(entitlement || error || subscription.customer?.activeSubscriptions.length) && <button type="button" className="membership-link membership-retry" disabled={busy} onClick={() => void subscription.manage()}>Aboneliği yönet</button>}
          <footer className="membership-links">
            <button type="button" disabled={busy || loading} onClick={() => void subscription.restore()}>Geri yükle</button><span aria-hidden="true">·</span>
            <button type="button" onClick={() => void openPolicy("terms")}>Koşullar</button><span aria-hidden="true">·</span>
            <button type="button" onClick={() => void openPolicy("privacy")}>Gizlilik</button>
          </footer>
        </div>
      </div>
    </main> : <>{children}
      <button type="button" className="membership-profile membership-round" aria-label="Üyeliğim" onClick={() => accountRef.current?.showModal()}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden="true"><circle cx="12" cy="8" r="3.2" /><path d="M5 20v-1a7 7 0 0 1 14 0v1" /></svg></button>
      <dialog ref={accountRef} className="membership-sheet" aria-labelledby="membership-title" onCancel={event => { if (busy) event.preventDefault(); }}>
        <div className="membership-sheet-heading"><span className="membership-eyebrow">ÜYELİĞİM</span><button type="button" className="membership-round" disabled={busy} aria-label="Üyelik penceresini kapat" onClick={() => accountRef.current?.close()}>×</button></div>
        <h2 id="membership-title">{membership.status === "trial" ? "Deneme süren devam ediyor." : membership.status === "cancelled" ? "Yenileme kapalı." : membership.status === "billing-issue" ? "Ödemeni kontrol et." : "İyi okumalar."}</h2>
        {membership.status === "cancelled" && <p className="membership-caption">Mevcut üyelik süren boyunca okumaya devam edebilirsin.</p>}
        {membership.status === "billing-issue" && <p className="membership-caption">Ödeme bilgilerini mağazadan güncelleyebilirsin.</p>}
        <dl className="membership-details"><div><dt>Paket</dt><dd>{currentPlan ? `${currentPlan.title} · ${currentPlan.price}` : "Tomar Pro"}</dd></div><div><dt>{membership.status === "trial" ? "Deneme bitişi" : membership.status === "cancelled" ? "Erişim bitişi" : "Yenileme"}</dt><dd>{formattedDate(entitlement?.expirationDate)}</dd></div></dl>
        {testStore && <p className="membership-test-note">Test alımları mağazanın abonelik listesinde görünmez. Gerçek ödeme alınmaz.</p>}
        <button type="button" className="primary-button membership-cta" disabled={busy} onClick={() => void subscription.manage()}>Aboneliği yönet<span aria-hidden="true">↗</span></button>
        <p className="membership-manage-note">Paket değiştirme ve iptal işlemleri mağazada yapılır.</p>
        {error && <p className="membership-error" role="alert">{error}</p>}
        {message && <p className="membership-status" role="status">{message}</p>}
        <div className="membership-links"><button type="button" disabled={busy} onClick={() => void subscription.restore()}>Satın alımları geri yükle</button><span aria-hidden="true">·</span><button type="button" onClick={() => void openPolicy("privacy")}>Gizlilik</button></div>
      </dialog>
    </>}
    <dialog ref={policyRef} className="membership-policy" aria-labelledby="membership-policy-title"><header className="membership-sheet-heading"><h2 id="membership-policy-title">{policy === "terms" ? "Test sürümü koşulları" : "Test sürümü gizlilik bilgisi"}</h2><button type="button" className="membership-round" aria-label="Kapat" onClick={() => policyRef.current?.close()}>×</button></header>
      {policy === "terms" ? <><p>Bu sürüm, Tomar abonelik akışını denemek içindir. Satın alımlar RevenueCat Test Store üzerinden simüle edilir; gerçek ödeme veya mağaza aboneliği oluşturulmaz.</p><p>Gerçek mağaza sürümünde fiyat ve varsa ücretsiz deneme, seçilen pakette gösterilir. Denemeden sonra seçilen paket ücreti alınır ve abonelik iptal edilmedikçe otomatik yenilenir. Abonelik yönetimi ilgili mağazanın sayfasından yapılır.</p><p>Paylaşılan pasajların kitap ve yazar bilgileri doğru olmalı; paylaşım için gerekli haklar gözetilmelidir.</p></> : <><p>Kaydedilen pasajların kimlikleri, tema ve son okunan pasaj cihazında saklanır. Pasajları okumak ve paylaşmak için Tomar sunucusuna bağlanılır; paylaştığın metin, kitap ve yazar bilgisi akışta yayımlanır.</p><p>Üyeliği doğrulamak için RevenueCat SDK'sı kullanılır. SDK anonim bir müşteri kimliği oluşturur ve satın alma, abonelik, cihaz ve bağlantı bilgilerini işler. Bu sürümde ödeme kartı bilgisi istenmez.</p><p>Test müşterisini ve test satın alımlarını RevenueCat panelinden yönetebilirsin. <a href="https://www.revenuecat.com/privacy" target="_blank" rel="noopener noreferrer">RevenueCat gizlilik politikası</a></p></>}
    </dialog>
  </>;
}
