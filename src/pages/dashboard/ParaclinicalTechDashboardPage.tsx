import RoleDashboardPage from "./RoleDashboardPage";
import { readAuthSession } from "@/utils/authSession";
export default function ParaclinicalTechDashboardPage() {
  return <RoleDashboardPage user={readAuthSession()!} />;
}
