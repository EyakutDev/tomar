import assert from "node:assert/strict";
import test from "node:test";
import type { CustomerInfo, PurchasesEntitlementInfo, PurchasesOfferings, PurchasesPackage } from "@revenuecat/purchases-capacitor";
import { membershipFrom, plansFrom, purchaseError, storeManagementUrl } from "../src/subscription-model.ts";

const entitlement = (overrides: Partial<PurchasesEntitlementInfo> = {}) => ({ identifier: "ttomar_pro", isActive: true, willRenew: true, periodType: "NORMAL", expirationDate: "2030-01-01T12:00:00Z", productIdentifier: "monthly:standard", store: "PLAY_STORE", billingIssueDetectedAt: null, ...overrides }) as PurchasesEntitlementInfo;
const customer = (item: PurchasesEntitlementInfo | null, extras: Partial<CustomerInfo> = {}) => ({ entitlements: { all: item ? { [item.identifier]: item } : {}, active: item?.isActive ? { [item.identifier]: item } : {} }, managementURL: null, ...extras }) as CustomerInfo;
const product = (period = "P1M", extras: Record<string, unknown> = {}) => ({ identifier: period === "P1M" ? "monthly" : "yearly", packageType: period === "P1M" ? "MONTHLY" : "ANNUAL", product: { identifier: "monthly", subscriptionPeriod: period, priceString: "₺79,90", introPrice: null, defaultOption: null, installmentsInfo: null, ...extras } }) as unknown as PurchasesPackage;
const offerings = (...packages: PurchasesPackage[]) => ({ current: { availablePackages: packages }, all: {} }) as PurchasesOfferings;

test("yalnızca doğru erişim hakkı okuma kilidini açar", () => {
  assert.equal(membershipFrom(customer(entitlement({ identifier: "other" })), "ttomar_pro").access, false);
  assert.equal(membershipFrom(null, "ttomar_pro").access, false);
  assert.equal(membershipFrom(customer(entitlement()), "ttomar_pro").status, "active");
});
test("aktif deneme okuma erişimi verir", () => {
  const result = membershipFrom(customer(entitlement({ periodType: "TRIAL" })), "ttomar_pro");
  assert.equal(result.status, "trial"); assert.equal(result.access, true);
});
test("yenileme iptali kalan erişimi sonlandırmaz", () => {
  const result = membershipFrom(customer(entitlement({ willRenew: false, unsubscribeDetectedAt: "2026-12-01T00:00:00Z" })), "ttomar_pro");
  assert.equal(result.status, "cancelled"); assert.equal(result.access, true);
});
test("ödeme sorunu ve geçmiş tarih aktif mağaza toleransını iptal etmez", () => {
  const result = membershipFrom(customer(entitlement({ billingIssueDetectedAt: "2026-12-01T00:00:00Z", expirationDate: "2026-12-01T00:00:00Z" })), "ttomar_pro");
  assert.equal(result.status, "billing-issue"); assert.equal(result.access, true);
});
test("süresi dolan hak aktif ürün kayıtları olsa da erişim vermez", () => {
  const result = membershipFrom(customer(entitlement({ isActive: false }), { activeSubscriptions: ["monthly"] }), "ttomar_pro");
  assert.equal(result.status, "expired"); assert.equal(result.access, false);
});
test("fiyat ve dönem mağazadan alınır; yıllık toplam ücret korunur", () => {
  const result = plansFrom(offerings(product("P1Y", { priceString: "€29.99" }), product()), "android");
  assert.deepEqual(result.map(p => [p.period, p.price]), [["ay", "₺79,90"], ["yıl", "€29.99"]]);
  assert.equal(result[0].trial, null);
});
test("iOS denemesi yalnızca doğrulanmış uygunlukta gösterilir", () => {
  const offer = offerings(product("P1M", { introPrice: { price: 0, period: "P3D", cycles: 1 } }));
  assert.equal(plansFrom(offer, "ios")[0].trial, null);
  assert.equal(plansFrom(offer, "ios", { monthly: 1 })[0].trial, null);
  assert.equal(plansFrom(offer, "ios", { monthly: 2 })[0].trial, "3 gün");
});
test("Android uygun varsayılan denemeyi ve tam yenileme fiyatını gösterir", () => {
  const offer = offerings(product("P1M", { priceString: "Ücretsiz", defaultOption: { freePhase: { billingPeriod: { iso8601: "P1W" }, billingCycleCount: 1 }, fullPricePhase: { price: { formatted: "₺89,90" } } } }));
  const plan = plansFrom(offer, "android")[0];
  assert.equal(plan.trial, "1 hafta"); assert.equal(plan.price, "₺89,90");
});
test("tanımlanmayan dönem ve taksitli veya ücretli giriş paketleri sunulmaz", () => {
  assert.equal(plansFrom(offerings(product("P1W"), product("P1M", { installmentsInfo: {} }), product("P1M", { defaultOption: { isPrepaid: true } }), product("P1M", { introPrice: { price: 1.99 } })), "android").length, 0);
  assert.deepEqual(plansFrom({ current: null, all: {} }, "ios"), []);
});
test("mağaza yönlendirmesi doğru ürün kimliğini kullanır ve güvenilmeyen URL'yi reddeder", () => {
  const url = new URL(storeManagementUrl("android", customer(entitlement(), { managementURL: "https://play.google.com.bad.example/" }), entitlement()));
  assert.equal(url.hostname, "play.google.com"); assert.equal(url.searchParams.get("sku"), "monthly"); assert.equal(url.searchParams.get("package"), "online.ttomar.app");
  assert.equal(storeManagementUrl("ios", customer(null), null), "https://apps.apple.com/account/subscriptions");
  assert.equal(new URL(storeManagementUrl("android", customer(null), entitlement({ store: "TEST_STORE" }))).searchParams.has("sku"), false);
  assert.equal(storeManagementUrl("android", customer(null, { managementURL: "https://apps.apple.com/account/subscriptions" }), null), "https://apps.apple.com/account/subscriptions");
});
test("vazgeçilen satın alma hata sayılmaz; bekleyen ödeme erişim sözü vermez", () => {
  assert.equal(purchaseError({ code: 1 }), null); assert.equal(purchaseError({ userCancelled: true }), null);
  assert.match(purchaseError({ code: "20" })!, /onay bekliyor/);
  assert.match(purchaseError({ code: "10" })!, /Bağlantı/);
  assert.match(purchaseError({ code: "42" })!, /tamamlanamadı/);
});
