import AuthScreen from "../auth-screen";
import { getPublicPlans } from "@/lib/public-plans";
import { getDefaultPlanId, getPlatformName } from "@/lib/platform-settings";

export default async function InscriptionPage({
  searchParams,
}: {
  searchParams: Promise<{ planId?: string | string[] }>;
}) {
  const plans = await getPublicPlans();
  const platformName = await getPlatformName();
  const rawPlanId = (await searchParams).planId;
  const requestedPlanId = Array.isArray(rawPlanId) ? rawPlanId[0] : rawPlanId;
  const defaultPlanId = await getDefaultPlanId();
  const preferredPlanId = requestedPlanId || defaultPlanId;
  const initialPlanId = preferredPlanId && plans.some((p) => p.id === preferredPlanId) ? preferredPlanId : "";
  return <AuthScreen initialMode="signup" plans={plans} initialPlanId={initialPlanId} platformName={platformName} />;
}
