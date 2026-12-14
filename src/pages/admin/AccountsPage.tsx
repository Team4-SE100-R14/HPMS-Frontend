import { useNavigate } from "react-router-dom";
import IdentityManagement, {
  type IdentityTab,
} from "@/components/admin/IdentityManagement";
import TopNav from "@/components/layout/TopNav";
import Button from "@/components/ui/Button";
import { useAuth } from "@/hooks/useAuth";
import { PATHS } from "@/router/paths";
import { getLoginPathForRole } from "@/utils/session";

export function AccountsPage({
  initialTab = "staff",
}: {
  initialTab?: IdentityTab;
}) {
  const navigate = useNavigate();
  const { user, logout } = useAuth();

  if (!user || user.role !== "admin") return null;

  const onLogout = async () => {
    try {
      await logout();
      navigate(getLoginPathForRole(user.role), { replace: true });
    } catch {
      // AuthProvider displays the error toast when server logout confirmation fails.
    }
  };

  const handleTabChange = (nextTab: IdentityTab) => {
    const targetPath =
      nextTab === "patient"
        ? PATHS.ADMIN.PATIENT_ACCOUNTS
        : PATHS.ADMIN.STAFF_ACCOUNTS;
    navigate(targetPath, { replace: true });
  };

  return (
    <div className="flex min-h-screen flex-col bg-canvas text-text-primary">
      <TopNav
        user={user}
        onLogout={onLogout}
        title={
          initialTab === "patient"
            ? "Quản lý tài khoản bệnh nhân"
            : "Quản lý tài khoản nhân viên"
        }
        securityControls={{
          openStaffDirectory: () => navigate(PATHS.ADMIN.STAFF_MFA),
        }}
      />
      <main className="mx-auto w-full max-w-7xl flex-1 space-y-4 p-4 lg:p-6">
        <div className="flex justify-end">
          <Button
            variant="ghost"
            onClick={() => navigate(PATHS.DASHBOARD.ADMIN)}
          >
            Quay về Trang chủ của tôi
          </Button>
        </div>
        <IdentityManagement
          currentUser={user}
          initialTab={initialTab}
          onTabChange={handleTabChange}
        />
      </main>
    </div>
  );
}

export default AccountsPage;
