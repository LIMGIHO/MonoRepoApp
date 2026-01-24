import type { CustomerInfo } from 'react-native-purchases';

export const PREMIUM_ENTITLEMENT_ID = 'premium';

export const derivePremiumStateFromCustomerInfo = (
  info: CustomerInfo,
  entitlementId: string = PREMIUM_ENTITLEMENT_ID
): { isPremium: boolean; expirationDate: string | null } => {
  const activeEntitlements = Object.values(info.entitlements.active || {});
  const matchedEntitlement = info.entitlements.active[entitlementId];
  const entitlement = matchedEntitlement ?? activeEntitlements[0] ?? null;
  const isPremium = Boolean(entitlement && entitlement.isActive);
  const expirationDate = entitlement?.expirationDate || null;

  return { isPremium, expirationDate };
};
