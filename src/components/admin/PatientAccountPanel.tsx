import { useEffect, useState } from "react";
import AccountLockModal from "@/components/admin/AccountLockModal";
import AdminMfaResetModal, {
  type MfaResetTarget,
} from "@/components/admin/AdminMfaResetModal";
import ConfirmAccountActionModal from "@/components/admin/ConfirmAccountActionModal";
import HealthRecordLockModal from "@/components/admin/HealthRecordLockModal";
import TemporaryPasswordModal from "@/components/admin/TemporaryPasswordModal";
import {
  FILTER_CONTROL,
  ReportFilterBar,
  ReportPanel,
  TD,
  TH,
  TR_HOVER,
} from "@/components/reports/ReportParts";
import Button from "@/components/ui/Button";
import {
  KeyRound,
  Lock,
  LockOpen,
  Phone,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldAlert,
  UserCheck,
} from "@/components/ui/Icon";
import { Notice } from "@/components/ui/Notice";
import Pagination from "@/components/ui/Pagination";
import RowActionMenu from "@/components/ui/RowActionMenu";
import { LoadingState } from "@/components/ui/Spinner";
import TextInput from "@/components/ui/TextInput";
import { useToast } from "@/components/ui/useToast";
import { adminAccountService } from "@/services/adminAccountService";
import { getErrorMessage, isAbortError } from "@/services/apiError";
import type {
  AdminAccountStatus,
  AuthUser,
  PatientAccountAdminResponse,
} from "@/types/account";
import type { PaginationMeta } from "@/types/common";
import {
  ACCOUNT_STATUS_META,
  formatAdminDateTime,
} from "@/utils/adminAccounts";

export interface PatientAccountPanelProps {
  currentUser?: AuthUser;
}

const DEFAULT_PAGE_SIZE = 20;

export function PatientAccountPanel({ currentUser }: PatientAccountPanelProps) {
  const [searchInput, setSearchInput] = useState("");
  const [appliedSearch, setAppliedSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"" | AdminAccountStatus>("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
  const [reloadNonce, setReloadNonce] = useState(0);

  const requestKey = `${statusFilter}|${appliedSearch}|${page}|${pageSize}|${reloadNonce}`;
  const [fetchState, setFetchState] = useState<{
    settledKey: string;
    items: PatientAccountAdminResponse[];
    pagination: PaginationMeta;
    error: string;
  }>({
    settledKey: "",
    items: [],
    pagination: {
      page: 0,
      size: DEFAULT_PAGE_SIZE,
      totalElements: 0,
      totalPages: 1,
      hasNext: false,
      hasPrevious: false,
    },
    error: "",
  });
  const loading = fetchState.settledKey !== requestKey;
  const patients = fetchState.items;
  const pagination = fetchState.pagination;
  const error = loading ? "" : fetchState.error;
  const toast = useToast();

  const [lockingPatient, setLockingPatient] =
    useState<PatientAccountAdminResponse | null>(null);
  const [lockingHealthRecord, setLockingHealthRecord] =
    useState<PatientAccountAdminResponse | null>(null);
  const [unlockingPatient, setUnlockingPatient] =
    useState<PatientAccountAdminResponse | null>(null);
  const [resetPwPatient, setResetPwPatient] =
    useState<PatientAccountAdminResponse | null>(null);
  const [mfaResetTarget, setMfaResetTarget] =
    useState<MfaResetTarget | null>(null);
  const [tempPasswordModal, setTempPasswordModal] = useState<{
    patientCode: string;
    fullName: string;
    temporaryPassword: string;
  } | null>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      const next = searchInput.trim();
      setAppliedSearch((prev) => {
        if (prev !== next) setPage(1);
        return next;
      });
    }, 300);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;

    adminAccountService
      .listPatientAccounts(
        {
          status: statusFilter || undefined,
          q: appliedSearch || undefined,
          page: page - 1,
          size: pageSize,
        },
        { signal: controller.signal },
      )
      .then((res) => {
        if (!active) return;
        setFetchState({
          settledKey: requestKey,
          items: res.items,
          pagination: res.pagination,
          error: "",
        });
      })
      .catch((err) => {
        if (!active || isAbortError(err)) return;
        setFetchState((prev) => ({
          ...prev,
          settledKey: requestKey,
          error: getErrorMessage(err),
        }));
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [requestKey, statusFilter, appliedSearch, page, pageSize]);

  const actor: AuthUser = currentUser ?? {
    id: "",
    name: "Quản trị viên",
    role: "admin",
  };

  const hasFilters = Boolean(appliedSearch || statusFilter);

  const resetFilters = () => {
    setSearchInput("");
    setAppliedSearch("");
    setStatusFilter("");
    setPage(1);
  };

  return (
    <section className="space-y-5">
      <ReportFilterBar>
        <div className="grid gap-3 md:grid-cols-[minmax(0,1fr)_220px_auto]">
          <div>
            <label
              htmlFor="patient-account-search"
              className="mb-1.5 block text-xs font-semibold text-text-secondary"
            >
              Tìm kiếm bệnh nhân
            </label>
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-text-muted" />
              <TextInput
                id="patient-account-search"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Mã bệnh nhân, họ tên, SĐT (10 số) hoặc CCCD (12 số)..."
                className="py-2 pl-9 pr-3 text-sm"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="patient-account-status"
              className="mb-1.5 block text-xs font-semibold text-text-secondary"
            >
              Trạng thái tài khoản
            </label>
            <select
              id="patient-account-status"
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value as "" | AdminAccountStatus);
                setPage(1);
              }}
              className={FILTER_CONTROL}
            >
              <option value="">Tất cả trạng thái</option>
              <option value="ACTIVE">Đang hoạt động</option>
              <option value="LOCKED">Đã khóa</option>
              <option value="NO_ACCOUNT">Chưa có tài khoản</option>
            </select>
          </div>

          <div className="flex items-end gap-2">
            {hasFilters && (
              <Button
                type="button"
                variant="ghost"
                className="h-10 border border-border-subtle"
                onClick={resetFilters}
              >
                Xóa lọc
              </Button>
            )}
            <Button
              type="button"
              variant="secondary"
              className="h-10"
              disabled={loading}
              onClick={() => setReloadNonce((n) => n + 1)}
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`}
              />
              Làm mới
            </Button>
          </div>
        </div>
      </ReportFilterBar>

      {error && <Notice tone="error">{error}</Notice>}

      <ReportPanel
        title="Tài khoản bệnh nhân"
        subtitle={`Hiển thị ${patients.length} / ${pagination.totalElements} bệnh nhân.`}
      >
        <table className="w-full min-w-[960px] text-left">
          <thead>
            <tr className="border-b border-border-subtle bg-subsurface/60">
              <th className={TH}>Bệnh nhân</th>
              <th className={TH}>Liên hệ / CCCD</th>
              <th className={TH}>Xác thực 2 bước (MFA)</th>
              <th className={TH}>Đăng nhập gần nhất</th>
              <th className={TH}>Tài khoản</th>
              <th className={TH}>Hồ sơ sức khỏe</th>
              <th className={`${TH} text-right`}>Thao tác</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border-subtle">
            {loading && patients.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-5">
                  <LoadingState
                    compact
                    size="sm"
                    label="Đang tải danh sách tài khoản bệnh nhân…"
                  />
                </td>
              </tr>
            ) : patients.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-5 py-12 text-center">
                  <UserCheck className="mx-auto h-8 w-8 text-text-muted" />
                  <p className="mt-2 text-sm font-medium text-text-primary">
                    Không tìm thấy bệnh nhân phù hợp
                  </p>
                  <p className="mt-1 text-xs text-text-muted">
                    Thử thay đổi từ khóa tìm kiếm hoặc bộ lọc trạng thái.
                  </p>
                </td>
              </tr>
            ) : (
              patients.map((patient) => {
                const hasLoginAccount = patient.status !== "NO_ACCOUNT";
                const statusMeta = ACCOUNT_STATUS_META[patient.status];
                const isHealthRecordLocked =
                  patient.healthRecordStatus === "LOCKED";
                const canLockHealthRecord =
                  patient.healthRecordStatus === "ACTIVE";
                return (
                  <tr key={patient.patientCode} className={TR_HOVER}>
                    <td className={TD}>
                      <div className="font-semibold text-text-primary">
                        {patient.fullName}
                      </div>
                      <div className="mt-0.5 flex flex-wrap items-center gap-2">
                        <span className="rounded bg-brand-surface px-1.5 py-0.5 font-mono text-[11px] font-bold text-brand-deep">
                          {patient.patientCode}
                        </span>
                        {patient.mustChangePassword && (
                          <span className="rounded bg-warning-bg px-1.5 py-0.5 text-[10px] font-semibold text-warning">
                            Chờ đổi MK
                          </span>
                        )}
                      </div>
                    </td>

                    <td className={TD}>
                      <div className="flex items-center gap-1.5 font-mono text-xs text-text-primary">
                        <Phone className="h-3 w-3 shrink-0 text-text-muted" />
                        <span>{patient.phoneNumberMasked || "—"}</span>
                      </div>
                      <div className="mt-0.5 font-mono text-[11px] text-text-muted">
                        CCCD: {patient.citizenIdMasked || "Chưa có"}
                      </div>
                    </td>

                    <td className={TD}>
                      {hasLoginAccount ? (
                        <span
                          className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                            patient.mfaEnrolled
                              ? "bg-normal-bg text-normal"
                              : "bg-warning-bg text-warning"
                          }`}
                        >
                          <span
                            className={`h-1.5 w-1.5 rounded-full ${
                              patient.mfaEnrolled
                                ? "bg-normal"
                                : "bg-warning"
                            }`}
                          />
                          {patient.mfaEnrolled
                            ? "Đã thiết lập"
                            : "Chưa thiết lập"}
                        </span>
                      ) : (
                        <span className="text-xs text-text-muted">—</span>
                      )}
                    </td>

                    <td className={`${TD} font-mono text-xs text-text-secondary`}>
                      {hasLoginAccount
                        ? formatAdminDateTime(patient.lastLoginAt)
                        : "Chưa mở cổng"}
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

                    <td className={TD}>
                      {patient.healthRecordStatus ? (
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span
                              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 font-heading text-xs font-semibold ${
                                isHealthRecordLocked
                                  ? "border-critical-border bg-critical-bg text-critical"
                                  : "border-normal/25 bg-normal-bg text-normal"
                              }`}
                            >
                              <span
                                className={`h-1.5 w-1.5 rounded-full ${
                                  isHealthRecordLocked
                                    ? "bg-critical"
                                    : "bg-normal"
                                }`}
                              />
                              {isHealthRecordLocked ? "Đã khóa" : "Đang hoạt động"}
                            </span>
                            {patient.healthRecordId && (
                              <span className="font-mono text-[11px] text-text-muted">
                                {patient.healthRecordId}
                              </span>
                            )}
                          </div>
                          {isHealthRecordLocked &&
                            patient.healthRecordLockReason && (
                              <p
                                title={patient.healthRecordLockReason}
                                className="max-w-[220px] truncate text-[11px] text-text-secondary"
                              >
                                Lý do: {patient.healthRecordLockReason}
                              </p>
                            )}
                        </div>
                      ) : (
                        <span className="text-xs text-text-muted">
                          Chưa khởi tạo
                        </span>
                      )}
                    </td>

                    <td className={`${TD} whitespace-nowrap text-right`}>
                      <RowActionMenu
                        ariaLabel={`Thao tác cho ${patient.fullName}`}
                        items={[
                          {
                            id: "lock-health-record",
                            label: "Khóa hồ sơ sức khỏe",
                            icon: <ShieldAlert className="h-3.5 w-3.5" />,
                            tone: "danger",
                            disabled: !canLockHealthRecord,
                            disabledReason: isHealthRecordLocked
                              ? "Hồ sơ sức khỏe đã bị khóa vĩnh viễn"
                              : "Bệnh nhân chưa có hồ sơ sức khỏe",
                            onClick: () => setLockingHealthRecord(patient),
                          },
                          {
                            id: "toggle-lock",
                            label:
                              patient.status === "LOCKED"
                                ? "Mở khóa tài khoản"
                                : "Khóa tài khoản",
                            icon:
                              patient.status === "LOCKED" ? (
                                <LockOpen className="h-3.5 w-3.5" />
                              ) : (
                                <Lock className="h-3.5 w-3.5" />
                              ),
                            tone:
                              patient.status === "LOCKED"
                                ? "default"
                                : "danger",
                            disabled: !hasLoginAccount,
                            disabledReason:
                              "Bệnh nhân chưa đăng ký tài khoản cổng bệnh nhân",
                            onClick: () => {
                              if (patient.status === "LOCKED") {
                                setUnlockingPatient(patient);
                              } else {
                                setLockingPatient(patient);
                              }
                            },
                          },
                          {
                            id: "reset-password",
                            label: "Đặt lại mật khẩu tạm thời",
                            icon: <RotateCcw className="h-3.5 w-3.5" />,
                            disabled: !hasLoginAccount,
                            disabledReason:
                              "Bệnh nhân chưa đăng ký tài khoản cổng bệnh nhân",
                            onClick: () => setResetPwPatient(patient),
                          },
                          {
                            id: "reset-mfa",
                            label: "Đặt lại xác thực 2 bước (MFA)",
                            icon: <KeyRound className="h-3.5 w-3.5" />,
                            disabled: !hasLoginAccount,
                            disabledReason:
                              "Bệnh nhân chưa đăng ký tài khoản cổng bệnh nhân",
                            onClick: () =>
                              setMfaResetTarget({
                                type: "patient",
                                code: patient.patientCode,
                                fullName: patient.fullName,
                                mfaEnrolled: patient.mfaEnrolled,
                                recoveryCodesRemaining:
                                  patient.recoveryCodesRemaining,
                              }),
                          },
                        ]}
                      />
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>

        {pagination.totalElements > 0 && (
          <div className="border-t border-border-subtle px-5 py-3">
            <Pagination
              currentPage={page}
              totalPages={Math.max(1, pagination.totalPages)}
              totalItems={pagination.totalElements}
              pageSize={pageSize}
              onPageChange={setPage}
              onPageSizeChange={(nextSize) => {
                setPageSize(nextSize);
                setPage(1);
              }}
              itemLabel="bệnh nhân"
            />
          </div>
        )}
      </ReportPanel>

      {lockingHealthRecord && (
        <HealthRecordLockModal
          patientCode={lockingHealthRecord.patientCode}
          fullName={lockingHealthRecord.fullName}
          healthRecordId={lockingHealthRecord.healthRecordId}
          onClose={() => setLockingHealthRecord(null)}
          onConfirm={async (reason) => {
            const targetCode = lockingHealthRecord.patientCode;
            const targetName = lockingHealthRecord.fullName;
            await adminAccountService.lockPatientHealthRecord(
              targetCode,
              reason,
            );
            setLockingHealthRecord(null);
            toast.show(
              `Đã khóa vĩnh viễn hồ sơ sức khỏe của bệnh nhân ${targetName} (${targetCode}).`,
            );
            setReloadNonce((n) => n + 1);
          }}
        />
      )}

      {lockingPatient && (
        <AccountLockModal
          accountType="patient"
          accountCode={lockingPatient.patientCode}
          fullName={lockingPatient.fullName}
          onClose={() => setLockingPatient(null)}
          onConfirm={async (reason) => {
            const targetCode = lockingPatient.patientCode;
            const targetName = lockingPatient.fullName;
            await adminAccountService.lockPatientAccount(targetCode, reason);
            setLockingPatient(null);
            toast.show(
              `Đã khóa tài khoản bệnh nhân ${targetName} (${targetCode}). Toàn bộ phiên đã bị thu hồi.`,
            );
            setReloadNonce((n) => n + 1);
          }}
        />
      )}

      {unlockingPatient && (
        <ConfirmAccountActionModal
          title="Mở khóa tài khoản bệnh nhân"
          description={`Xác nhận mở khóa tài khoản cho bệnh nhân ${unlockingPatient.fullName} (${unlockingPatient.patientCode})? Bệnh nhân sẽ có thể đăng nhập lại sau khi mở khóa.`}
          confirmLabel="Xác nhận mở khóa"
          onClose={() => setUnlockingPatient(null)}
          onConfirm={async () => {
            const targetCode = unlockingPatient.patientCode;
            const targetName = unlockingPatient.fullName;
            await adminAccountService.unlockPatientAccount(targetCode);
            setUnlockingPatient(null);
            toast.show(
              `Đã mở khóa tài khoản bệnh nhân ${targetName} (${targetCode}).`,
            );
            setReloadNonce((n) => n + 1);
          }}
        />
      )}

      {resetPwPatient && (
        <ConfirmAccountActionModal
          title="Cấp mật khẩu tạm thời cho bệnh nhân"
          description={`Xác nhận đặt lại mật khẩu tạm thời cho bệnh nhân ${resetPwPatient.fullName} (${resetPwPatient.patientCode})?`}
          warning="Mật khẩu hiện tại sẽ bị thay thế, toàn bộ phiên đăng nhập sẽ bị thu hồi và bệnh nhân phải đổi mật khẩu ở lần đăng nhập kế tiếp."
          confirmLabel="Cấp mật khẩu tạm thời"
          confirmVariant="danger"
          onClose={() => setResetPwPatient(null)}
          onConfirm={async () => {
            const targetCode = resetPwPatient.patientCode;
            const targetName = resetPwPatient.fullName;
            const response =
              await adminAccountService.resetPatientPassword(targetCode);
            setResetPwPatient(null);
            setTempPasswordModal({
              patientCode: response.patientCode,
              fullName: targetName,
              temporaryPassword: response.temporaryPassword,
            });
            toast.show(
              `Đã cấp mật khẩu tạm thời mới cho bệnh nhân ${targetName} (${targetCode}).`,
            );
            setReloadNonce((n) => n + 1);
          }}
        />
      )}

      {mfaResetTarget && (
        <AdminMfaResetModal
          actor={actor}
          target={mfaResetTarget}
          onClose={() => setMfaResetTarget(null)}
          onConfirm={async (reason) => {
            const targetCode = mfaResetTarget.code;
            const targetName = mfaResetTarget.fullName;
            await adminAccountService.resetPatientMfa(targetCode, reason);
            setMfaResetTarget(null);
            toast.show(
              `Đã đặt lại xác thực 2 bước (MFA) cho bệnh nhân ${targetName} (${targetCode}). Bệnh nhân sẽ phải thiết lập lại MFA ở lần đăng nhập kế tiếp.`,
            );
            setReloadNonce((n) => n + 1);
          }}
        />
      )}

      {tempPasswordModal && (
        <TemporaryPasswordModal
          title="Mật khẩu tạm thời cho bệnh nhân"
          accountCode={tempPasswordModal.patientCode}
          accountLabel="Mã bệnh nhân"
          fullName={tempPasswordModal.fullName}
          temporaryPassword={tempPasswordModal.temporaryPassword}
          description="Bàn giao trực tiếp cho bệnh nhân sau khi xác minh danh tính."
          onClose={() => setTempPasswordModal(null)}
        />
      )}

      {toast.node}
    </section>
  );
}

export default PatientAccountPanel;
