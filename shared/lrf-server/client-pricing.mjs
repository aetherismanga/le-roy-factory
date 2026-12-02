// One server-only policy is shared by Firebase and the two Vercel gateways.
import pricing from '../../functions/pro-client-pricing.cjs';
export const {purchasePriceMultiplier, adjustedAmount, adjustedPrices, adjustedEliosRates} = pricing;
