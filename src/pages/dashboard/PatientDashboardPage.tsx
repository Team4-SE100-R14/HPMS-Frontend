import RoleDashboardPage from "./RoleDashboardPage";
import { readAuthSession } from "@/utils/authSession";
export default function PatientDashboardPage() {
  return <RoleDashboardPage user={readAuthSession()!} />;
}
