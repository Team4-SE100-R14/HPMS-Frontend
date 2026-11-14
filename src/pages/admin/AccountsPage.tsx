import IdentityManagement from "@/components/admin/IdentityManagement";
import { DEMO_USERS } from "@/utils/demoUsers";

export function AccountsPage() {
  return (
    <div className="flex min-h-screen flex-col bg-canvas text-text-primary">
      <div className="mx-auto w-full max-w-7xl flex-1 p-4 lg:p-6">
        <IdentityManagement currentUser={DEMO_USERS.admin.user} />
      </div>
    </div>
  );
}

export default AccountsPage;
