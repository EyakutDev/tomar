import type { CustomerInfo, PurchasesEntitlementInfo, PurchasesOfferings, PurchasesPackage } from "@revenuecat/purchases-capacitor";

export type MembershipStatus = "inactive" | "expired" | "trial" | "active" | "cancelled" | "billing-issue";
export interface Membership {
  access: boolean;
  status: MembershipStatus;
  entitlement: PurchasesEntitlementInfo | null;
}
export interface SubscriptionPlan {
  id: string;
  title: string;
  period: "ay" | "yıl";
  price: string;
  trial: string | null;
  package: PurchasesPackage;
}

export function membershipFrom(info: CustomerInfo | null, entitlementId: string): Membership {
  const entitlement = info?.entitlements.all[entitlementId] ?? info?.entitlements.active[entitlementId] ?? null;
  if (!entitlement) return { access: false, status: "inactive", entitlement: null };
  // Cancellation and payment retry don't revoke access while RevenueCat says it is active.
  if (!entitlement.isActive) return { access: false, status: "expired", entitlement };
  const status = entitlement.billingIssueDetectedAt ? "billing-issue"
    : !entitlement.willRenew ? "cancelled"
    : entitlement.periodType === "TRIAL" ? "trial" : "active";
  return { access: true, status, entitlement };
}

function periodLabel(period: string, cycles = 1): string | null {
  const match = /^P(\d+)([DWMY])$/.exec(period);
  if (!match || cycles < 1) return null;
  const unit = { D: "gün", W: "hafta", M: "ay", Y: "yıl" }[match[2]];
  const count = Number(match[1]) * cycles;
  return unit && count > 0 ? `${count} ${unit}` : null;
}

export function plansFrom(offerings: PurchasesOfferings, platform: string, eligibility: Record<string, number> = {}): SubscriptionPlan[] {
  return (offerings.current?.availablePackages ?? []).flatMap(aPackage => {
    const product = aPackage.product;
    const option = product.defaultOption;
    const period = product.subscriptionPeriod;
    // This first version sells the agreed monthly/yearly auto-renewing plans only.
    if (period !== "P1M" && period !== "P1Y") return [];
    if (product.installmentsInfo || option?.isPrepaid || option?.installmentsInfo || option?.introPhase || (product.introPrice && product.introPrice.price !== 0)) return [];
    let trial: string | null = null;
    if (platform === "android" && option?.freePhase) {
      trial = periodLabel(option.freePhase.billingPeriod.iso8601, option.freePhase.billingCycleCount ?? 1);
    } else if (platform === "ios" && eligibility[product.identifier] === 2 && product.introPrice?.price === 0) {
      trial = periodLabel(product.introPrice.period, product.introPrice.cycles);
    }
    return [{ id: aPackage.identifier, title: period === "P1M" ? "Aylık" : "Yıllık", period: period === "P1M" ? "ay" as const : "yıl" as const,
      price: option?.fullPricePhase?.price.formatted ?? product.priceString, trial, package: aPackage }];
  }).sort((a, b) => a.period === b.period ? 0 : a.period === "ay" ? -1 : 1);
}

export function purchaseError(error: unknown): string | null {
  if (!error || typeof error !== "object") return "İşlem tamamlanamadı. Lütfen yeniden dene.";
  const value = error as { code?: string | number; userCancelled?: boolean };
  if (value.userCancelled || String(value.code) === "1") return null;
  if (String(value.code) === "20") return "Ödeme onay bekliyor. Onaylandığında üyeliğin otomatik güncellenecek.";
  if (String(value.code) === "10" || String(value.code) === "35") return "Bağlantı kurulamadı. İnternetini kontrol edip yeniden dene.";
  return "İşlem tamamlanamadı. Lütfen yeniden dene veya satın alımlarını geri yükle.";
}

export function storeManagementUrl(platform: string, info: CustomerInfo | null, entitlement: PurchasesEntitlementInfo | null): string {
  if (info?.managementURL) {
    try {
      const url = new URL(info.managementURL);
      if (url.protocol === "https:" && !url.username && !url.password && ["apps.apple.com", "itunes.apple.com", "play.google.com"].includes(url.hostname)) return url.href;
    } catch { /* Fall back to the device's official store. */ }
  }
  if (platform === "ios") return "https://apps.apple.com/account/subscriptions";
  const url = new URL("https://play.google.com/store/account/subscriptions");
  url.searchParams.set("package", "online.ttomar.app");
  if (entitlement?.store === "PLAY_STORE") url.searchParams.set("sku", entitlement.productIdentifier.split(":")[0]);
  return url.href;
}
