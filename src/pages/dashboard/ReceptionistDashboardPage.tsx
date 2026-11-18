import RoleDashboardPage from "./RoleDashboardPage";
import { readAuthSession } from "@/utils/authSession";
export default function ReceptionistDashboardPage() {
  return <RoleDashboardPage user={readAuthSession()!} />;
}
