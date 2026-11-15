import RoleDashboardPage from "./RoleDashboardPage";
import { readAuthSession } from "@/utils/authSession";
export default function AdminDashboardPage() {
  return <RoleDashboardPage user={readAuthSession()!} />;
}
