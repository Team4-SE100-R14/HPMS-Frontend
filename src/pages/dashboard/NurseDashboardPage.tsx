import RoleDashboardPage from "./RoleDashboardPage";
import { readAuthSession } from "@/utils/authSession";
export default function NurseDashboardPage() {
  return <RoleDashboardPage user={readAuthSession()!} />;
}
