import RoleDashboardPage from "./RoleDashboardPage";
import { readAuthSession } from "@/utils/authSession";
export default function PhysicianDashboardPage() {
  return <RoleDashboardPage user={readAuthSession()!} />;
}
