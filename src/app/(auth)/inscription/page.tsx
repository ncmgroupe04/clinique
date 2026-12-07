import AuthScreen from "../auth-screen";
import { getPublicPlans } from "@/lib/public-plans";

export default async function InscriptionPage({
  searchParams,
}: {
  searchParams: Promise<{ planId?: string | string[] }>;
}) {
  const plans = await getPublicPlans();
  const rawPlanId = (await searchParams).planId;
  const requestedPlanId = Array.isArray(rawPlanId) ? rawPlanId[0] : rawPlanId;
  const initialPlanId = requestedPlanId && plans.some((p) => p.id === requestedPlanId) ? requestedPlanId : "";
  return <AuthScreen initialMode="signup" plans={plans} initialPlanId={initialPlanId} />;
}
