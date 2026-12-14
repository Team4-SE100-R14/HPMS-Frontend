import { useEffect, useState } from "react";
import AccountLockModal from "@/components/admin/AccountLockModal";
import AdminMfaResetModal, {
  type MfaResetTarget,
} from "@/components/admin/AdminMfaResetModal";
import ConfirmAccountActionModal from "@/components/admin/ConfirmAccountActionModal";
import CreateStaffModal from "@/components/admin/CreateStaffModal";
import PatientAccountPanel from "@/components/admin/PatientAccountPanel";
import StaffProfileModal from "@/components/admin/StaffProfileModal";
import TemporaryPasswordModal from "@/components/admin/TemporaryPasswordModal";
import {
  FILTER_CONTROL,
  ReportFilterBar,
  ReportKpi,
  ReportPanel,
  TD,
  TH,
  TR_HOVER,
} from "@/components/reports/ReportParts";
import Button from "@/components/ui/Button";
import {
  Building2,
  Edit3,
  KeyRound,
  Lock,
  LockOpen,
  Phone,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldCheck,
  Stethoscope,
  UserCheck,
  UserPlus,
  Users,
  X,
} from "@/components/ui/Icon";
import { Notice } from "@/components/ui/Notice";
import Pagination from "@/components/ui/Pagination";
import TextInput from "@/components/ui/TextInput";
import Tooltip from "@/components/ui/Tooltip";
import { adminAccountService } from "@/services/adminAccountService";
import { getErrorMessage, isAbortError } from "@/services/apiError";
import { authService } from "@/services/authService";
import type {
  AuthUser,
  StaffAccountFilterStatus,
  StaffAccountResponse,
  StaffRole,
} from "@/types/account";
import type { CurrentAccountResponse } from "@/types/auth";
import type { PaginationMeta } from "@/types/common";
import {
  ACCOUNT_STATUS_META,
  ALL_STAFF_ROLE_OPTIONS,
  formatAdminDateTime,
  STAFF_ROLE_META,
} from "@/utils/adminAccounts";
import { getDepartmentName, HOSPITAL_DEPARTMENTS } from "@/utils/departments";

export type IdentityTab = "staff" | "patient";

export interface IdentityManagementProps {
  currentUser?: AuthUser;
  initialTab?: IdentityTab;
  onTabChange?: (tab: IdentityTab) => void;
}

interface StaffSummaryStats {
  total: number | null;
  active: number | null;
  locked: number | null;
  clinical: number | null;
}

interface TempPasswordDialogState {
  title: string;
  staffId: string;
  fullName: string;
  temporaryPassword: string;
  description?: string;
}

export default function IdentityManagement({
  currentUser,
  initialTab = "staff",
  onTabChange,
}: IdentityManagementProps) {
  const [internalTab, setInternalTab] = useState<IdentityTab>(initialTab);
  const activeTab = onTabChange ? initialTab : internalTab;

  const handleTabSwitch = (nextTab: IdentityTab) => {
    if (nextTab === "staff" && activeTab !== "staff") {
      setLoading(true);
      setListError("");
    }
    if (!onTabChange) {
      setInternalTab(nextTab);
    }
    onTabChange?.(nextTab);
  };

  // Staff directory state
  const [accountsList, setAccountsList] = useState<StaffAccountResponse[]>([]);
  const [pagination, setPagination] = useState<PaginationMeta>({
    page: 0,
    size: 10,
    totalElements: 0,
    totalPages: 1,
    hasNext: false,
    hasPrevious: false,
  });
  const [loading, setLoading] = useState(true);
  const [listError, setListError] = useState("");
  const [stats, setStats] = useState<StaffSummaryStats | null>(null);
  const [currentMe, setCurrentMe] = useState<CurrentAccountResponse | null>(
    null,
  );

  // Filters & pagination (1-based in UI, 0-based for backend)
  const [query, setQuery] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [departmentFilter, setDepartmentFilter] = useState("");
  const [roleFilter, setRoleFilter] = useState<StaffRole | "">("");
  const [statusFilter, setStatusFilter] = useState<
    StaffAccountFilterStatus | ""
  >("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [reloadTick, setReloadTick] = useState(0);

  // Action dialogs & notifications
  const [notice, setNotice] = useState<string | null>(null);
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [editingStaff, setEditingStaff] =
    useState<StaffAccountResponse | null>(null);
  const [lockingStaff, setLockingStaff] =
    useState<StaffAccountResponse | null>(null);
  const [unlockingStaff, setUnlockingStaff] =
    useState<StaffAccountResponse | null>(null);
  const [resetPasswordStaff, setResetPasswordStaff] =
    useState<StaffAccountResponse | null>(null);
  const [mfaResetTarget, setMfaResetTarget] =
    useState<MfaResetTarget | null>(null);
  const [tempPasswordDialog, setTempPasswordDialog] =
    useState<TempPasswordDialogState | null>(null);

  useEffect(() => {
    const trimmed = query.trim();
    if (trimmed === debouncedQuery) return;
    const timer = globalThis.setTimeout(() => {
      setLoading(true);
      setListError("");
      setPage(1);
      setDebouncedQuery(trimmed);
    }, 300);
    return () => globalThis.clearTimeout(timer);
  }, [query, debouncedQuery]);

  // Identify current signed-in admin for proactive self-action prevention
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
    if (activeTab !== "staff") return;
    const controller = new AbortController();

    async function loadStats() {
      const results = await Promise.allSettled([
        adminAccountService.listStaffAccounts(
          { page: 0, size: 1 },
          { signal: controller.signal },
        ),
        adminAccountService.listStaffAccounts(
          { status: "ACTIVE", page: 0, size: 1 },
          { signal: controller.signal },
        ),
        adminAccountService.listStaffAccounts(
          { status: "LOCKED", page: 0, size: 1 },
          { signal: controller.signal },
        ),
        adminAccountService.listStaffAccounts(
          { role: "DOCTOR", page: 0, size: 1 },
          { signal: controller.signal },
        ),
        adminAccountService.listStaffAccounts(
          { role: "NURSE", page: 0, size: 1 },
          { signal: controller.signal },
        ),
      ]);
      if (controller.signal.aborted) return;

      const [allRes, activeRes, lockedRes, doctorRes, nurseRes] = results;
      const total =
        allRes.status === "fulfilled"
          ? allRes.value.pagination.totalElements
          : null;
      const active =
        activeRes.status === "fulfilled"
          ? activeRes.value.pagination.totalElements
          : null;
      const locked =
        lockedRes.status === "fulfilled"
          ? lockedRes.value.pagination.totalElements
          : null;
      const clinical =
        doctorRes.status === "fulfilled" && nurseRes.status === "fulfilled"
          ? doctorRes.value.pagination.totalElements +
            nurseRes.value.pagination.totalElements
          : null;

      if (
        total === null &&
        active === null &&
        locked === null &&
        clinical === null
      ) {
        setStats(null);
        return;
      }

      setStats({ total, active, locked, clinical });
    }

    void loadStats();
    return () => controller.abort();
  }, [activeTab, reloadTick]);

  useEffect(() => {
    if (activeTab !== "staff") return;
    const controller = new AbortController();

    async function loadStaffAccounts() {
      let redirected = false;
      try {
        const result = await adminAccountService.listStaffAccounts(
          {
            q: debouncedQuery || undefined,
            role: roleFilter || undefined,
            status: statusFilter || undefined,
            departmentCode: departmentFilter || undefined,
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
            setListError("");
            setPage(nextPage);
            return;
          }
        }
        setAccountsList(result.items);
        setPagination(result.pagination);
        setListError("");
      } catch (err) {
        if (isAbortError(err)) return;
        setListError(getErrorMessage(err));
      } finally {
        if (!controller.signal.aborted && !redirected) {
          setLoading(false);
        }
      }
    }

    void loadStaffAccounts();
    return () => controller.abort();
  }, [
    activeTab,
    debouncedQuery,
    roleFilter,
    statusFilter,
    departmentFilter,
    page,
    pageSize,
    reloadTick,
  ]);

  const triggerReload = () => {
    setLoading(true);
    setListError("");
    setReloadTick((tick) => tick + 1);
  };

  const isSelfAccount = (account: StaffAccountResponse): boolean => {
    if (currentUser && currentUser.id === account.staffId) return true;
    if (currentMe?.username && currentMe.username === account.staffId) {
      return true;
    }
    return false;
  };

  const actor: AuthUser = currentUser ?? {
    id: "",
    name: currentMe?.fullName || "Quản trị viên",
    role: "admin",
  };

  return (
    <>
      <section className="space-y-6">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <div className="mb-1 flex items-center gap-2 font-heading text-xs font-semibold uppercase tracking-wider text-brand-deep">
              <Building2 className="h-4 w-4" />
              Quản trị tài khoản &amp; Bảo mật truy cập
            </div>
            <h2 className="heading-page text-2xl font-bold text-text-primary">
              Quản trị tài khoản Bệnh viện &amp; Bệnh nhân
            </h2>
            <p className="mt-1 text-xs text-text-muted">
              Quản lý hồ sơ nhân sự, khóa/mở khóa tài khoản, cấp mật khẩu tạm
              thời và đặt lại MFA cho nhân viên y tế và bệnh nhân.
            </p>
          </div>
          {activeTab === "staff" && (
            <Button
              onClick={() => setIsCreateOpen(true)}
              className="flex items-center gap-2 self-start sm:self-auto"
            >
              <UserPlus className="h-4 w-4" />
              Cấp tài khoản nhân viên
            </Button>
          )}
        </div>

        {/* Sub-tab navigation */}
        <div
          role="tablist"
          aria-label="Phân loại tài khoản quản trị"
          className="flex flex-wrap gap-2 border-b border-border-subtle pb-3"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "staff"}
            onClick={() => handleTabSwitch("staff")}
            className={`inline-flex cursor-pointer items-center gap-2 rounded-lg border px-4 py-2 font-heading text-xs font-bold transition-colors sm:text-sm ${
              activeTab === "staff"
                ? "border-brand-primary/40 bg-brand-surface text-brand-deep shadow-clinical-xs"
                : "border-border-subtle bg-surface text-text-secondary hover:bg-subsurface hover:text-text-primary"
            }`}
          >
            <Users className="h-4 w-4" />
            Tài khoản nhân viên
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "patient"}
            onClick={() => handleTabSwitch("patient")}
            className={`inline-flex cursor-pointer items-center gap-2 rounded-lg border px-4 py-2 font-heading text-xs font-bold transition-colors sm:text-sm ${
              activeTab === "patient"
                ? "border-brand-primary/40 bg-brand-surface text-brand-deep shadow-clinical-xs"
                : "border-border-subtle bg-surface text-text-secondary hover:bg-subsurface hover:text-text-primary"
            }`}
          >
            <UserCheck className="h-4 w-4" />
            Tài khoản bệnh nhân
          </button>
        </div>

        {activeTab === "patient" ? (
          <PatientAccountPanel currentUser={actor} />
        ) : (
          <div className="space-y-6">
            {notice && (
              <Notice tone="info">
                <div className="flex items-start justify-between gap-4">
                  <span className="font-medium">{notice}</span>
                  <button
                    type="button"
                    aria-label="Đóng thông báo"
                    onClick={() => setNotice(null)}
                    className="cursor-pointer rounded p-0.5 text-info hover:bg-brand-primary/10"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              </Notice>
            )}

            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              <ReportKpi
                compact
                label="Tổng nhân sự"
                value={stats?.total != null ? String(stats.total) : "—"}
                tone="blue"
                note="Hồ sơ nhân viên toàn viện"
                icon={<Users className="h-4 w-4" />}
              />
              <ReportKpi
                compact
                label="Bác sĩ & Điều dưỡng"
                value={stats?.clinical != null ? String(stats.clinical) : "—"}
                tone="green"
                note="Nhân sự khối lâm sàng"
                icon={<Stethoscope className="h-4 w-4" />}
              />
              <ReportKpi
                compact
                label="Đang hoạt động"
                value={stats?.active != null ? String(stats.active) : "—"}
                tone="green"
                note="Tài khoản đang kích hoạt"
                icon={<ShieldCheck className="h-4 w-4" />}
              />
              <ReportKpi
                compact
                label="Đang tạm khóa"
                value={stats?.locked != null ? String(stats.locked) : "—"}
                tone={
                  stats?.locked != null && stats.locked > 0 ? "amber" : "blue"
                }
                note={
                  stats?.locked != null
                    ? stats.locked > 0
                      ? "Tài khoản bị khóa đăng nhập"
                      : "Không có tài khoản bị khóa"
                    : "Không tải được thống kê"
                }
                icon={<Lock className="h-4 w-4" />}
              />
            </div>

            <ReportFilterBar>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <div className="relative">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-text-muted" />
                  <TextInput
                    type="text"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Tìm mã NV, họ tên, SĐT (10 số), CCCD (12 số)..."
                    className="h-10 py-2 pl-9 pr-3 text-xs"
                  />
                </div>

                <div>
                  <select
                    value={departmentFilter}
                    onChange={(e) => {
                      setLoading(true);
                      setListError("");
                      setDepartmentFilter(e.target.value);
                      setPage(1);
                    }}
                    aria-label="Lọc theo khoa phòng"
                    className={`${FILTER_CONTROL} text-xs`}
                  >
                    <option value="">Tất cả khoa / phòng</option>
                    {HOSPITAL_DEPARTMENTS.map((dept) => (
                      <option key={dept.code} value={dept.code}>
                        {dept.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <select
                    value={roleFilter}
                    onChange={(e) => {
                      setLoading(true);
                      setListError("");
                      setRoleFilter(e.target.value as StaffRole | "");
                      setPage(1);
                    }}
                    aria-label="Lọc theo vai trò"
                    className={`${FILTER_CONTROL} text-xs`}
                  >
                    <option value="">Tất cả vai trò</option>
                    {ALL_STAFF_ROLE_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <select
                    value={statusFilter}
                    onChange={(e) => {
                      setLoading(true);
                      setListError("");
                      setStatusFilter(
                        e.target.value as StaffAccountFilterStatus | "",
                      );
                      setPage(1);
                    }}
                    aria-label="Lọc theo trạng thái"
                    className={`${FILTER_CONTROL} text-xs`}
                  >
                    <option value="">Tất cả trạng thái</option>
                    <option value="ACTIVE">Đang hoạt động</option>
                    <option value="LOCKED">Đã khóa</option>
                  </select>
                </div>
              </div>
            </ReportFilterBar>

            {listError && (
              <Notice tone="error">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <span>{listError}</span>
                  <Button size="sm" variant="secondary" onClick={triggerReload}>
                    Thử lại
                  </Button>
                </div>
              </Notice>
            )}

            <ReportPanel
              title="Danh sách tài khoản nhân sự y tế"
              subtitle="Dữ liệu đồng bộ trực tiếp từ hệ thống quản trị tài khoản. Thông tin SĐT và CCCD được che để bảo vệ dữ liệu cá nhân."
              actions={
                <div className="flex items-center gap-2">
                  <span className="rounded-full bg-brand-surface px-3 py-1 font-mono text-xs font-semibold text-brand-deep">
                    {pagination.totalElements} tài khoản
                  </span>
                  <Button
                    size="sm"
                    variant="secondary"
                    disabled={loading}
                    onClick={triggerReload}
                    aria-label="Làm mới danh sách nhân viên"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    Làm mới
                  </Button>
                </div>
              }
            >
              <table className="w-full min-w-[1120px] text-left text-sm">
                <thead>
                  <tr className="bg-subsurface">
                    <th className={TH}>Mã NV</th>
                    <th className={TH}>Họ và tên &amp; Liên hệ</th>
                    <th className={TH}>Vai trò</th>
                    <th className={TH}>Khoa / Phòng</th>
                    <th className={TH}>Đăng nhập gần nhất</th>
                    <th className={TH}>Bảo mật MFA</th>
                    <th className={TH}>Trạng thái</th>
                    <th className={`${TH} text-right`}>Thao tác</th>
                  </tr>
                </thead>
                <tbody>
                  {loading ? (
                    <tr>
                      <td
                        colSpan={8}
                        className="px-4 py-12 text-center text-xs text-text-muted"
                      >
                        Đang tải danh sách tài khoản nhân viên…
                      </td>
                    </tr>
                  ) : accountsList.length === 0 ? (
                    <tr>
                      <td
                        colSpan={8}
                        className="px-4 py-12 text-center text-xs text-text-muted"
                      >
                        Không tìm thấy tài khoản nhân viên nào phù hợp với bộ
                        lọc hiện tại.
                      </td>
                    </tr>
                  ) : (
                    accountsList.map((account) => {
                      const roleMeta = STAFF_ROLE_META[account.role];
                      const RoleIcon = roleMeta.icon;
                      const statusMeta = ACCOUNT_STATUS_META[account.status];
                      const self = isSelfAccount(account);
                      const hasAccount = account.status !== "NO_ACCOUNT";
                      const disableSecurityActions = self || !hasAccount;

                      return (
                        <tr
                          key={account.staffId}
                          className={`${TR_HOVER} ${
                            account.status === "LOCKED"
                              ? "bg-subsurface/40 opacity-80"
                              : ""
                          }`}
                        >
                          <td className={`${TD} whitespace-nowrap`}>
                            <div className="font-mono text-xs font-bold text-brand-deep">
                              {account.staffId}
                            </div>
                          </td>

                          <td className={TD}>
                            <div className="flex items-center gap-1.5">
                              <span className="font-heading text-xs font-bold text-text-primary">
                                {account.fullName}
                              </span>
                              {self && (
                                <span className="inline-flex rounded bg-brand-surface px-1.5 py-0.5 text-[10px] font-bold text-brand-deep">
                                  Bạn
                                </span>
                              )}
                            </div>
                            <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px] text-text-muted">
                              <span className="flex items-center gap-1 font-mono">
                                <Phone className="h-3 w-3" />
                                {account.phoneNumberMasked ?? "Chưa ghi nhận"}
                              </span>
                              {account.citizenIdMasked && (
                                <>
                                  <span>·</span>
                                  <span className="font-mono">
                                    CCCD: {account.citizenIdMasked}
                                  </span>
                                </>
                              )}
                            </div>
                          </td>

                          <td className={`${TD} whitespace-nowrap`}>
                            <span
                              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold ${roleMeta.badgeClass}`}
                            >
                              <RoleIcon className="h-3.5 w-3.5 shrink-0" />
                              {roleMeta.label}
                            </span>
                          </td>

                          <td className={`${TD} text-xs`}>
                            {account.departmentCodes.length > 0 ? (
                              <div className="flex flex-wrap gap-1">
                                {account.departmentCodes.map((code) => (
                                  <span
                                    key={code}
                                    className="inline-flex rounded-md border border-border-subtle bg-canvas px-2 py-0.5 text-[11px] font-medium text-text-primary"
                                  >
                                    {getDepartmentName(code)}
                                  </span>
                                ))}
                              </div>
                            ) : (
                              <span className="text-text-muted">
                                Toàn viện / Chưa phân khoa
                              </span>
                            )}
                          </td>

                          <td
                            className={`${TD} whitespace-nowrap font-mono text-xs text-text-muted`}
                          >
                            <div>{formatAdminDateTime(account.lastLoginAt)}</div>
                            {account.mustChangePassword && (
                              <div className="mt-0.5 text-[10px] font-semibold text-warning">
                                Bắt buộc đổi mật khẩu
                              </div>
                            )}
                          </td>

                          <td className={`${TD} whitespace-nowrap`}>
                            <span
                              className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                                account.mfaEnrolled
                                  ? "bg-normal-bg text-normal"
                                  : "bg-warning-bg text-warning"
                              }`}
                            >
                              <span
                                className={`h-1.5 w-1.5 rounded-full ${
                                  account.mfaEnrolled
                                    ? "bg-normal"
                                    : "bg-warning"
                                }`}
                              />
                              {account.mfaEnrolled
                                ? "Đã thiết lập"
                                : "Chưa thiết lập"}
                            </span>
                            <div className="mt-1 font-mono text-[10px] text-text-muted">
                              {account.recoveryCodesRemaining} mã khôi phục
                            </div>
                          </td>

                          <td className={`${TD} whitespace-nowrap`}>
                            <span
                              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 font-heading text-xs font-semibold ${statusMeta.badgeClass}`}
                            >
                              <span
                                className={`h-1.5 w-1.5 rounded-full ${statusMeta.dotClass}`}
                              />
                              {statusMeta.label}
                            </span>
                          </td>

                          <td className={`${TD} whitespace-nowrap text-right`}>
                            <div className="flex items-center justify-end gap-1">
                              <Tooltip content="Xem & sửa hồ sơ nhân viên">
                                <button
                                  type="button"
                                  onClick={() => setEditingStaff(account)}
                                  aria-label={`Xem và sửa hồ sơ ${account.fullName}`}
                                  className="interactive-tactile flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg border border-border-subtle bg-surface text-text-secondary shadow-clinical-xs transition-colors hover:border-brand-primary hover:bg-brand-surface hover:text-brand-deep"
                                >
                                  <Edit3 className="h-3.5 w-3.5" />
                                </button>
                              </Tooltip>

                              <Tooltip
                                content={
                                  self
                                    ? "Không thể tự khóa tài khoản đang đăng nhập"
                                    : !hasAccount
                                      ? "Nhân viên chưa có tài khoản đăng nhập"
                                      : account.status === "LOCKED"
                                        ? "Mở khóa tài khoản"
                                        : "Khóa tài khoản"
                                }
                              >
                                <button
                                  type="button"
                                  disabled={disableSecurityActions}
                                  onClick={() => {
                                    if (account.status === "LOCKED") {
                                      setUnlockingStaff(account);
                                    } else {
                                      setLockingStaff(account);
                                    }
                                  }}
                                  aria-label={`${
                                    account.status === "LOCKED"
                                      ? "Mở khóa"
                                      : "Khóa"
                                  } tài khoản ${account.fullName}`}
                                  className={`interactive-tactile flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg border shadow-clinical-xs transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${
                                    account.status === "LOCKED"
                                      ? "border-normal/30 bg-normal-bg text-normal hover:bg-normal-bg/80"
                                      : "border-border-subtle bg-surface text-text-secondary hover:border-critical-border hover:bg-critical-bg hover:text-critical"
                                  }`}
                                >
                                  {account.status === "LOCKED" ? (
                                    <LockOpen className="h-3.5 w-3.5" />
                                  ) : (
                                    <Lock className="h-3.5 w-3.5" />
                                  )}
                                </button>
                              </Tooltip>

                              <Tooltip
                                content={
                                  self
                                    ? "Không thể tự đặt lại mật khẩu từ màn hình quản trị"
                                    : !hasAccount
                                      ? "Nhân viên chưa có tài khoản đăng nhập"
                                      : "Đặt lại mật khẩu tạm thời"
                                }
                              >
                                <button
                                  type="button"
                                  disabled={disableSecurityActions}
                                  onClick={() => setResetPasswordStaff(account)}
                                  aria-label={`Đặt lại mật khẩu cho ${account.fullName}`}
                                  className="interactive-tactile flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg border border-border-subtle bg-surface text-text-secondary shadow-clinical-xs transition-colors hover:border-warning hover:bg-warning-bg hover:text-warning disabled:cursor-not-allowed disabled:opacity-40"
                                >
                                  <RotateCcw className="h-3.5 w-3.5" />
                                </button>
                              </Tooltip>

                              <Tooltip
                                content={
                                  self
                                    ? "Không thể tự đặt lại MFA cho chính mình"
                                    : !hasAccount
                                      ? "Nhân viên chưa có tài khoản đăng nhập"
                                      : "Đặt lại xác thực 2 bước (MFA)"
                                }
                              >
                                <button
                                  type="button"
                                  disabled={disableSecurityActions}
                                  onClick={() =>
                                    setMfaResetTarget({
                                      type: "staff",
                                      code: account.staffId,
                                      fullName: account.fullName,
                                      subtitle:
                                        account.departmentCodes
                                          .map(getDepartmentName)
                                          .join(", ") || "Toàn viện",
                                      mfaEnrolled: account.mfaEnrolled,
                                      recoveryCodesRemaining:
                                        account.recoveryCodesRemaining,
                                      isSelf: self,
                                    })
                                  }
                                  aria-label={`Đặt lại MFA cho ${account.fullName}`}
                                  className="interactive-tactile flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg border border-border-subtle bg-surface text-text-secondary shadow-clinical-xs transition-colors hover:border-role-paraclinical-border hover:bg-role-paraclinical-bg hover:text-role-paraclinical disabled:cursor-not-allowed disabled:opacity-40"
                                >
                                  <KeyRound className="h-3.5 w-3.5" />
                                </button>
                              </Tooltip>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>

              <Pagination
                currentPage={page}
                totalPages={Math.max(1, pagination.totalPages)}
                totalItems={pagination.totalElements}
                pageSize={pageSize}
                onPageChange={(nextPage) => {
                  setLoading(true);
                  setListError("");
                  setPage(nextPage);
                }}
                onPageSizeChange={(size) => {
                  setLoading(true);
                  setListError("");
                  setPageSize(size);
                  setPage(1);
                }}
                pageSizeOptions={[5, 10, 20, 50]}
                itemLabel="tài khoản nhân sự"
              />
            </ReportPanel>
          </div>
        )}
      </section>

      {isCreateOpen && (
        <CreateStaffModal
          onClose={() => setIsCreateOpen(false)}
          onCreated={(created) => {
            setIsCreateOpen(false);
            setNotice(
              `Đã tạo tài khoản cho ${created.account.fullName} (${created.account.staffId}).`,
            );
            setTempPasswordDialog({
              title: "Tạo tài khoản nhân viên thành công",
              staffId: created.account.staffId,
              fullName: created.account.fullName,
              temporaryPassword: created.temporaryPassword,
              description:
                "Mã nhân viên đồng thời là tên đăng nhập. Vui lòng bàn giao mật khẩu tạm thời bên dưới cho nhân sự.",
            });
            setPage(1);
            triggerReload();
          }}
        />
      )}

      {editingStaff && (
        <StaffProfileModal
          key={editingStaff.staffId}
          staffId={editingStaff.staffId}
          initialAccount={editingStaff}
          onClose={() => setEditingStaff(null)}
          onUpdated={(updated) => {
            setEditingStaff(null);
            setAccountsList((prev) =>
              prev.map((item) =>
                item.staffId === updated.staffId ? updated : item,
              ),
            );
            setNotice(
              `Đã cập nhật hồ sơ và phân công khoa/phòng cho ${updated.fullName} (${updated.staffId}).`,
            );
            triggerReload();
          }}
        />
      )}

      {lockingStaff && (
        <AccountLockModal
          accountType="staff"
          accountCode={lockingStaff.staffId}
          fullName={lockingStaff.fullName}
          onClose={() => setLockingStaff(null)}
          onConfirm={async (reason) => {
            await adminAccountService.lockStaffAccount(
              lockingStaff.staffId,
              reason,
            );
            const target = lockingStaff;
            setLockingStaff(null);
            setNotice(
              `Đã tạm khóa tài khoản của ${target.fullName} (${target.staffId}). Toàn bộ phiên làm việc đã bị thu hồi.`,
            );
            triggerReload();
          }}
        />
      )}

      {unlockingStaff && (
        <ConfirmAccountActionModal
          title="Mở khóa tài khoản nhân viên"
          description={`Xác nhận mở khóa tài khoản cho ${unlockingStaff.fullName} (${unlockingStaff.staffId})? Nhân viên sẽ có thể đăng nhập lại sau khi mở khóa.`}
          confirmLabel="Xác nhận mở khóa"
          onClose={() => setUnlockingStaff(null)}
          onConfirm={async () => {
            await adminAccountService.unlockStaffAccount(
              unlockingStaff.staffId,
            );
            const target = unlockingStaff;
            setUnlockingStaff(null);
            setNotice(
              `Đã mở khóa tài khoản của ${target.fullName} (${target.staffId}).`,
            );
            triggerReload();
          }}
        />
      )}

      {resetPasswordStaff && (
        <ConfirmAccountActionModal
          title="Đặt lại mật khẩu tạm thời cho nhân viên"
          description={`Xác nhận cấp mật khẩu tạm thời mới cho ${resetPasswordStaff.fullName} (${resetPasswordStaff.staffId})?`}
          warning="Mật khẩu hiện tại sẽ bị thay thế, toàn bộ phiên đang hoạt động sẽ bị thu hồi và nhân viên phải đổi mật khẩu ở lần đăng nhập kế tiếp."
          confirmLabel="Cấp mật khẩu tạm thời"
          confirmVariant="danger"
          onClose={() => setResetPasswordStaff(null)}
          onConfirm={async () => {
            const target = resetPasswordStaff;
            const response = await adminAccountService.resetStaffPassword(
              target.staffId,
            );
            setResetPasswordStaff(null);
            setTempPasswordDialog({
              title: "Mật khẩu tạm thời mới cho nhân viên",
              staffId: response.staffId,
              fullName: target.fullName,
              temporaryPassword: response.temporaryPassword,
              description:
                "Tài khoản đã được mở khóa đăng nhập tạm thời nếu trước đó bị khóa do nhập sai nhiều lần.",
            });
            setNotice(
              `Đã cấp mật khẩu tạm thời mới cho ${target.fullName} (${target.staffId}).`,
            );
            triggerReload();
          }}
        />
      )}

      {mfaResetTarget && (
        <AdminMfaResetModal
          actor={actor}
          target={mfaResetTarget}
          onClose={() => setMfaResetTarget(null)}
          onConfirm={async (reason) => {
            await adminAccountService.resetStaffMfa(
              mfaResetTarget.code,
              reason,
            );
            const target = mfaResetTarget;
            setMfaResetTarget(null);
            setNotice(
              `Đã đặt lại xác thực 2 bước (MFA) cho ${target.fullName} (${target.code}). Nhân viên sẽ phải thiết lập lại MFA ở lần đăng nhập tiếp theo.`,
            );
            triggerReload();
          }}
        />
      )}

      {tempPasswordDialog && (
        <TemporaryPasswordModal
          title={tempPasswordDialog.title}
          accountCode={tempPasswordDialog.staffId}
          accountLabel="Mã nhân viên / Tên đăng nhập"
          fullName={tempPasswordDialog.fullName}
          temporaryPassword={tempPasswordDialog.temporaryPassword}
          description={tempPasswordDialog.description}
          onClose={() => setTempPasswordDialog(null)}
        />
      )}
    </>
  );
}
