import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import AdminMfaResetModal, {
  type MfaResetTarget,
} from "@/components/admin/AdminMfaResetModal";
import TopNav from "@/components/layout/TopNav";
import { SecurityAlert } from "@/components/security/SecurityDialog";
import Button from "@/components/ui/Button";
import { Notice } from "@/components/ui/Notice";
import Pagination from "@/components/ui/Pagination";
import { useAuth } from "@/hooks/useAuth";
import { PATHS } from "@/router/paths";
import { adminAccountService } from "@/services/adminAccountService";
import { getErrorMessage, isAbortError } from "@/services/apiError";
import { authService } from "@/services/authService";
import type { StaffAccountResponse } from "@/types/account";
import type { CurrentAccountResponse } from "@/types/auth";
import type { PaginationMeta } from "@/types/common";
import { STAFF_ROLE_META } from "@/utils/adminAccounts";
import { getDepartmentName } from "@/utils/departments";
import { getLoginPathForRole } from "@/utils/session";

export function StaffMfaPage() {
  const navigate = useNavigate();
  const { user, logout } = useAuth();

  const [staffList, setStaffList] = useState<StaffAccountResponse[]>([]);
  const [pagination, setPagination] = useState<PaginationMeta>({
    page: 0,
    size: 5,
    totalElements: 0,
    totalPages: 1,
    hasNext: false,
    hasPrevious: false,
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [currentMe, setCurrentMe] = useState<CurrentAccountResponse | null>(
    null,
  );

  const [target, setTarget] = useState<MfaResetTarget | null>(null);
  const [notice, setNotice] = useState("");
  const [query, setQuery] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(5);
  const [reloadTick, setReloadTick] = useState(0);

  useEffect(() => {
    const trimmed = query.trim();
    if (trimmed === debouncedQuery) return;
    const timer = globalThis.setTimeout(() => {
      setLoading(true);
      setError("");
      setPage(1);
      setDebouncedQuery(trimmed);
    }, 300);
    return () => globalThis.clearTimeout(timer);
  }, [query, debouncedQuery]);

  useEffect(() => {
    const controller = new AbortController();
    authService
      .getCurrentAccount({ signal: controller.signal })
      .then((me) => setCurrentMe(me))
      .catch(() => {
        // Non-critical hint; backend enforces ACC_006 authoritatively.
      });
    return () => controller.abort();
  }, []);

  useEffect(() => {
    if (!user || user.role !== "admin") return;
    const controller = new AbortController();

    async function loadStaffMfaList() {
      let redirected = false;
      try {
        const result = await adminAccountService.listStaffAccounts(
          {
            q: debouncedQuery || undefined,
            page: page - 1,
            size: pageSize,
          },
          { signal: controller.signal },
        );
        if (controller.signal.aborted) return;
        if (result.items.length === 0 && page > 1) {
          const nextPage = Math.max(1, result.pagination.totalPages);
          if (nextPage < page) {
            redirected = true;
            setLoading(true);
            setError("");
            setPage(nextPage);
            return;
          }
        }
        setStaffList(result.items);
        setPagination(result.pagination);
        setError("");
      } catch (err) {
        if (isAbortError(err)) return;
        setError(getErrorMessage(err));
      } finally {
        if (!controller.signal.aborted && !redirected) {
          setLoading(false);
        }
      }
    }

    void loadStaffMfaList();
    return () => controller.abort();
  }, [user, debouncedQuery, page, pageSize, reloadTick]);

  if (!user || user.role !== "admin") return null;

  const isSelfAccount = (account: StaffAccountResponse): boolean => {
    if (user.id === account.staffId) return true;
    if (currentMe?.username && currentMe.username === account.staffId) {
      return true;
    }
    return false;
  };

  const onLogout = async () => {
    try {
      await logout();
      navigate(getLoginPathForRole(user.role), { replace: true });
    } catch {
      // AuthProvider displays the error toast when server logout confirmation fails.
    }
  };

  const onHome = () => {
    navigate(PATHS.DASHBOARD.ADMIN);
  };

  return (
    <div className="min-h-screen bg-canvas">
      <TopNav
        user={user}
        onLogout={onLogout}
        title="Quản lý MFA nhân viên"
        securityControls={{
          openStaffDirectory: () => navigate(PATHS.ADMIN.STAFF_MFA),
        }}
      />
      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
        <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="mb-2 text-xs font-semibold text-brand-deep">
              Quản trị bảo mật
            </p>
            <h1 className="font-display text-2xl font-semibold text-text-primary">
              Quản lý MFA nhân viên
            </h1>
            <p className="mt-2 text-sm text-text-muted">
              Đặt lại xác thực khi nhân viên mất thiết bị và không còn mã khôi
              phục.
            </p>
          </div>
          <Button variant="ghost" onClick={onHome}>
            Quay về Trang chủ của tôi
          </Button>
        </div>
        <div className="mb-5">
          <SecurityAlert tone="warning">
            Chỉ đặt lại MFA sau khi xác minh trực tiếp danh tính nhân viên. Thao
            tác này thu hồi mã cũ và chấm dứt các phiên đang hoạt động.
          </SecurityAlert>
        </div>
        {notice && (
          <p
            role="status"
            className="mb-5 rounded-lg bg-normal-bg p-4 text-sm text-normal"
          >
            {notice}
          </p>
        )}
        {error && (
          <div className="mb-5">
            <Notice tone="error">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <span>{error}</span>
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => {
                    setLoading(true);
                    setError("");
                    setReloadTick((tick) => tick + 1);
                  }}
                >
                  Thử lại
                </Button>
              </div>
            </Notice>
          </div>
        )}
        <div className="overflow-hidden rounded-xl border border-border-subtle bg-surface shadow-sm">
          <div className="border-b border-border-subtle p-4">
            <label
              htmlFor="staff-mfa-query"
              className="mb-2 block text-xs font-medium text-text-secondary"
            >
              Tìm nhân viên
            </label>
            <input
              id="staff-mfa-query"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Nhập họ tên, mã nhân viên, SĐT (10 số) hoặc CCCD (12 số)"
              className="w-full rounded-lg border border-border-subtle bg-canvas px-3 py-2.5 text-sm text-text-primary focus:outline-none focus:ring-2 focus:ring-brand-primary"
            />
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-border-subtle bg-canvas text-xs text-text-muted">
                <tr>
                  {[
                    "Nhân viên y tế",
                    "Khoa / Vai trò",
                    "Trạng thái MFA",
                    "Thao tác",
                  ].map((label) => (
                    <th
                      key={label}
                      className="whitespace-nowrap px-5 py-3 font-semibold"
                    >
                      {label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td
                      colSpan={4}
                      className="p-6 text-center text-sm text-text-muted"
                    >
                      Đang tải danh sách nhân viên…
                    </td>
                  </tr>
                ) : (
                  staffList.map((account) => {
                    const own = isSelfAccount(account);
                    const noAccount = account.status === "NO_ACCOUNT";
                    const departmentsLabel =
                      account.departmentCodes.length > 0
                        ? account.departmentCodes
                            .map(getDepartmentName)
                            .join(", ")
                        : "Toàn viện / Chưa phân khoa";

                    return (
                      <tr
                        key={account.staffId}
                        className="border-b border-border-subtle last:border-0"
                      >
                        <td className="px-5 py-4">
                          <p className="font-semibold text-text-primary">
                            {account.fullName}
                          </p>
                          <p className="mt-1 font-mono text-xs text-text-muted">
                            {account.staffId}
                          </p>
                        </td>
                        <td className="px-5 py-4 text-text-secondary">
                          <p>{departmentsLabel}</p>
                          <p className="mt-1 text-xs text-text-muted">
                            {STAFF_ROLE_META[account.role].label}
                          </p>
                        </td>
                        <td className="px-5 py-4">
                          <span
                            className={`whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold ${
                              account.mfaEnrolled
                                ? "bg-normal-bg text-normal"
                                : "bg-warning-bg text-warning"
                            }`}
                          >
                            {account.mfaEnrolled
                              ? "Đã bật"
                              : "Cần thiết lập lại"}
                          </span>
                          <p className="mt-2 whitespace-nowrap font-mono text-xs text-text-muted">
                            {account.recoveryCodesRemaining} mã khôi phục còn lại
                          </p>
                        </td>
                        <td className="px-5 py-4">
                          <Button
                            variant="danger"
                            className="whitespace-nowrap"
                            disabled={own || noAccount}
                            title={
                              own
                                ? "Quản trị viên không thể tự đặt lại MFA cho chính mình."
                                : noAccount
                                  ? "Nhân viên chưa có tài khoản đăng nhập."
                                  : undefined
                            }
                            onClick={() => {
                              setNotice("");
                              setTarget({
                                type: "staff",
                                code: account.staffId,
                                fullName: account.fullName,
                                subtitle: departmentsLabel,
                                mfaEnrolled: account.mfaEnrolled,
                                recoveryCodesRemaining:
                                  account.recoveryCodesRemaining,
                                isSelf: own,
                              });
                            }}
                          >
                            Đặt lại MFA (Reset MFA)
                          </Button>
                          {own && (
                            <p className="mt-2 max-w-xs text-xs leading-relaxed text-critical">
                              Quản trị viên không thể tự đặt lại MFA cho chính
                              mình (Self-Reset Denial). Phải do một Quản trị
                              viên khác thực hiện.
                            </p>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
            {!loading && !staffList.length && (
              <p className="p-6 text-center text-sm text-text-muted">
                Không tìm thấy nhân viên phù hợp.
              </p>
            )}
          </div>
          <Pagination
            currentPage={page}
            totalPages={Math.max(1, pagination.totalPages)}
            totalItems={pagination.totalElements}
            pageSize={pageSize}
            onPageChange={(nextPage) => {
              setLoading(true);
              setError("");
              setPage(nextPage);
            }}
            onPageSizeChange={(size) => {
              setLoading(true);
              setError("");
              setPageSize(size);
              setPage(1);
            }}
            pageSizeOptions={[5, 10, 20]}
            itemLabel="nhân viên"
          />
        </div>
      </main>
      {target && (
        <AdminMfaResetModal
          actor={user}
          target={target}
          onClose={() => setTarget(null)}
          onConfirm={async (reason) => {
            await adminAccountService.resetStaffMfa(target.code, reason);
            setNotice(
              `Đã đặt lại MFA cho ${target.fullName} (${target.code}). Các phiên đã bị thu hồi; nhân viên phải thiết lập lại ở lần đăng nhập tiếp theo.`,
            );
            setTarget(null);
            setReloadTick((tick) => tick + 1);
          }}
        />
      )}
    </div>
  );
}

export default StaffMfaPage;
