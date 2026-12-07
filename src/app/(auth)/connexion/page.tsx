import AuthScreen from "../auth-screen";
import { getPublicPlans } from "@/lib/public-plans";
import { getPlatformName } from "@/lib/platform-settings";

export default async function ConnexionPage() {
  const plans = await getPublicPlans();
  const platformName = await getPlatformName();
  return <AuthScreen initialMode="login" plans={plans} platformName={platformName} />;
}
