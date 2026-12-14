import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import AccountLockModal from "@/components/admin/AccountLockModal";
import AdminMfaResetModal, {
  type MfaResetTarget,
} from "@/components/admin/AdminMfaResetModal";
import ConfirmAccountActionModal from "@/components/admin/ConfirmAccountActionModal";
import TemporaryPasswordModal from "@/components/admin/TemporaryPasswordModal";
import { ReportPanel } from "@/components/reports/ReportParts";
import Button from "@/components/ui/Button";
import {
  KeyRound,
  Lock,
  LockOpen,
  RefreshCw,
  RotateCcw,
  Search,
  UserCheck,
  X,
} from "@/components/ui/Icon";
import { Notice } from "@/components/ui/Notice";
import TextInput from "@/components/ui/TextInput";
import { adminAccountService } from "@/services/adminAccountService";
import { getErrorMessage, isAbortError } from "@/services/apiError";
import type {
  AuthUser,
  PatientAccountAdminResponse,
} from "@/types/account";
import {
  ACCOUNT_STATUS_META,
  formatAdminDateTime,
} from "@/utils/adminAccounts";

export interface PatientAccountPanelProps {
  currentUser?: AuthUser;
}

export function PatientAccountPanel({ currentUser }: PatientAccountPanelProps) {
  const [codeInput, setCodeInput] = useState("");
  const [activeCode, setActiveCode] = useState("");
  const [patient, setPatient] = useState<PatientAccountAdminResponse | null>(
    null,
  );
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState<string | null>(null);

  const [lockOpen, setLockOpen] = useState(false);
  const [unlockOpen, setUnlockOpen] = useState(false);
  const [resetPwConfirmOpen, setResetPwConfirmOpen] = useState(false);
  const [mfaResetTarget, setMfaResetTarget] =
    useState<MfaResetTarget | null>(null);
  const [tempPasswordModal, setTempPasswordModal] = useState<{
    patientCode: string;
    fullName: string;
    temporaryPassword: string;
  } | null>(null);

  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  const lookupPatient = useCallback(
    async (
      patientCode: string,
      options?: { clearCurrent?: boolean },
    ) => {
      const trimmed = patientCode.trim();
      if (!trimmed) return;

      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      if (options?.clearCurrent !== false) {
        setPatient(null);
        setLockOpen(false);
        setUnlockOpen(false);
        setResetPwConfirmOpen(false);
        setMfaResetTarget(null);
        setTempPasswordModal(null);
      }

      setLoading(true);
      setError("");
      setActiveCode(trimmed);

      try {
        const result = await adminAccountService.getPatientAccount(trimmed, {
          signal: controller.signal,
        });
        setPatient(result);
      } catch (err) {
        if (isAbortError(err)) return;
        setPatient(null);
        setError(getErrorMessage(err));
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    },
    [],
  );

  const handleSearch = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setNotice(null);
    void lookupPatient(codeInput);
  };

  const handleClear = () => {
    abortRef.current?.abort();
    setCodeInput("");
    setActiveCode("");
    setPatient(null);
    setError("");
    setNotice(null);
    setLockOpen(false);
    setUnlockOpen(false);
    setResetPwConfirmOpen(false);
    setMfaResetTarget(null);
    setTempPasswordModal(null);
    setLoading(false);
  };

  const actor: AuthUser = currentUser ?? {
    id: "",
    name: "Quản trị viên",
    role: "admin",
  };

  const hasLoginAccount = Boolean(patient && patient.status !== "NO_ACCOUNT");
  const statusMeta = patient ? ACCOUNT_STATUS_META[patient.status] : null;

  return (
    <section className="space-y-5">
      {notice && (
        <Notice tone="success">
          <div className="flex items-start justify-between gap-4">
            <span className="font-medium">{notice}</span>
            <button
              type="button"
              aria-label="Đóng thông báo"
              onClick={() => setNotice(null)}
              className="cursor-pointer rounded p-0.5 text-normal-deep hover:bg-normal/10"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </Notice>
      )}

      <ReportPanel
        title="Tra cứu & Quản trị tài khoản bệnh nhân"
        subtitle="Nhập chính xác mã bệnh nhân để kiểm tra trạng thái đăng nhập cổng bệnh nhân và thực hiện khóa, mở khóa hoặc cấp lại mật khẩu / MFA."
      >
        <div className="space-y-5 p-5">
          <form
            onSubmit={handleSearch}
            className="flex flex-col gap-3 sm:flex-row sm:items-end"
          >
            <div className="flex-1">
              <label
                htmlFor="patient-account-code"
                className="mb-1.5 block text-xs font-semibold text-text-secondary"
              >
                Mã bệnh nhân
              </label>
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-text-muted" />
                <TextInput
                  id="patient-account-code"
                  value={codeInput}
                  onChange={(e) => setCodeInput(e.target.value)}
                  placeholder="Nhập mã bệnh nhân (ví dụ: BN-26-0001 hoặc pat_001)..."
                  className="py-2.5 pl-9 pr-3 font-mono text-sm"
                />
              </div>
            </div>
            <div className="flex gap-2">
              <Button
                type="submit"
                disabled={loading || !codeInput.trim()}
              >
                {loading ? "Đang tra cứu…" : "Tra cứu"}
              </Button>
              {(activeCode || patient || error) && (
                <Button
                  type="button"
                  variant="ghost"
                  className="border border-border-subtle"
                  onClick={handleClear}
                  disabled={loading}
                >
                  Xóa
                </Button>
              )}
            </div>
          </form>

          {error && <Notice tone="error">{error}</Notice>}

          {!loading && !error && !patient && (
            <div className="rounded-xl border border-dashed border-border-strong bg-subsurface/40 px-6 py-10 text-center">
              <UserCheck className="mx-auto h-8 w-8 text-text-muted" />
              <p className="mt-3 text-sm font-medium text-text-primary">
                Chưa có dữ liệu bệnh nhân được chọn
              </p>
              <p className="mt-1 text-xs text-text-muted">
                Vui lòng nhập mã bệnh nhân ở ô phía trên để tra cứu trạng thái
                tài khoản.
              </p>
            </div>
          )}

          {patient && statusMeta && (
            <div className="space-y-5 rounded-xl border border-border-subtle bg-canvas p-5">
              <div className="flex flex-wrap items-start justify-between gap-4 border-b border-border-subtle pb-4">
                <div>
                  <div className="flex flex-wrap items-center gap-2.5">
                    <span className="rounded-md bg-brand-surface px-2.5 py-1 font-mono text-xs font-bold text-brand-deep">
                      {patient.patientCode}
                    </span>
                    <h3 className="font-heading text-lg font-bold text-text-primary">
                      {patient.fullName}
                    </h3>
                    <span
                      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 font-heading text-xs font-semibold ${statusMeta.badgeClass}`}
                    >
                      <span
                        className={`h-1.5 w-1.5 rounded-full ${statusMeta.dotClass}`}
                      />
                      {statusMeta.label}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-text-muted">
                    Thông tin quản trị tài khoản cổng bệnh nhân (không hiển thị
                    dữ liệu CCCD/liên hệ nhạy cảm).
                  </p>
                </div>

                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  disabled={loading}
                  onClick={() => void lookupPatient(patient.patientCode)}
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  Làm mới
                </Button>
              </div>

              {patient.status === "NO_ACCOUNT" && (
                <Notice tone="info">
                  Bệnh nhân này chưa đăng ký tài khoản đăng nhập cổng bệnh nhân.
                  Các thao tác khóa, đặt lại mật khẩu và đặt lại MFA chỉ khả
                  dụng sau khi bệnh nhân có tài khoản.
                </Notice>
              )}

              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <div className="rounded-lg border border-border-subtle bg-surface p-3.5">
                  <p className="text-[11px] font-medium text-text-muted">
                    Xác thực 2 lớp (MFA)
                  </p>
                  <p className="mt-1 text-sm font-semibold text-text-primary">
                    {patient.mfaEnrolled ? "Đã thiết lập" : "Chưa thiết lập"}
                  </p>
                  <p className="mt-0.5 font-mono text-xs text-text-muted">
                    {patient.recoveryCodesRemaining} mã khôi phục còn lại
                  </p>
                </div>

                <div className="rounded-lg border border-border-subtle bg-surface p-3.5">
                  <p className="text-[11px] font-medium text-text-muted">
                    Yêu cầu đổi mật khẩu
                  </p>
                  <p className="mt-1 text-sm font-semibold text-text-primary">
                    {patient.mustChangePassword
                      ? "Bắt buộc đổi ở lần đăng nhập tới"
                      : "Bình thường"}
                  </p>
                </div>

                <div className="rounded-lg border border-border-subtle bg-surface p-3.5">
                  <p className="text-[11px] font-medium text-text-muted">
                    Đăng nhập gần nhất
                  </p>
                  <p className="mt-1 font-mono text-xs font-semibold text-text-primary">
                    {formatAdminDateTime(patient.lastLoginAt)}
                  </p>
                </div>

                <div className="rounded-lg border border-border-subtle bg-surface p-3.5">
                  <p className="text-[11px] font-medium text-text-muted">
                    Ngày tạo tài khoản
                  </p>
                  <p className="mt-1 font-mono text-xs font-semibold text-text-primary">
                    {patient.accountCreatedAt
                      ? formatAdminDateTime(patient.accountCreatedAt)
                      : "Chưa tạo tài khoản"}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 border-t border-border-subtle pt-4">
                {patient.status === "LOCKED" ? (
                  <Button
                    type="button"
                    variant="secondary"
                    disabled={!hasLoginAccount || loading}
                    onClick={() => setUnlockOpen(true)}
                  >
                    <LockOpen className="h-4 w-4" />
                    Mở khóa tài khoản
                  </Button>
                ) : (
                  <Button
                    type="button"
                    variant="destructive"
                    disabled={!hasLoginAccount || loading}
                    onClick={() => setLockOpen(true)}
                  >
                    <Lock className="h-4 w-4" />
                    Khóa tài khoản
                  </Button>
                )}

                <Button
                  type="button"
                  variant="secondary"
                  disabled={!hasLoginAccount || loading}
                  onClick={() => setResetPwConfirmOpen(true)}
                >
                  <RotateCcw className="h-4 w-4" />
                  Đặt lại mật khẩu tạm
                </Button>

                <Button
                  type="button"
                  variant="secondary"
                  disabled={!hasLoginAccount || loading}
                  onClick={() =>
                    setMfaResetTarget({
                      type: "patient",
                      code: patient.patientCode,
                      fullName: patient.fullName,
                      mfaEnrolled: patient.mfaEnrolled,
                      recoveryCodesRemaining: patient.recoveryCodesRemaining,
                    })
                  }
                >
                  <KeyRound className="h-4 w-4" />
                  Đặt lại MFA
                </Button>
              </div>
            </div>
          )}
        </div>
      </ReportPanel>

      {lockOpen && patient && (
        <AccountLockModal
          accountType="patient"
          accountCode={patient.patientCode}
          fullName={patient.fullName}
          onClose={() => setLockOpen(false)}
          onConfirm={async (reason) => {
            const targetCode = patient.patientCode;
            const targetName = patient.fullName;
            await adminAccountService.lockPatientAccount(targetCode, reason);
            setLockOpen(false);
            setNotice(
              `Đã khóa tài khoản bệnh nhân ${targetName} (${targetCode}). Toàn bộ phiên đã bị thu hồi.`,
            );
            await lookupPatient(targetCode, { clearCurrent: false });
          }}
        />
      )}

      {unlockOpen && patient && (
        <ConfirmAccountActionModal
          title="Mở khóa tài khoản bệnh nhân"
          description={`Xác nhận mở khóa tài khoản cho bệnh nhân ${patient.fullName} (${patient.patientCode})? Bệnh nhân sẽ có thể đăng nhập lại sau khi mở khóa.`}
          confirmLabel="Xác nhận mở khóa"
          onClose={() => setUnlockOpen(false)}
          onConfirm={async () => {
            const targetCode = patient.patientCode;
            const targetName = patient.fullName;
            await adminAccountService.unlockPatientAccount(targetCode);
            setUnlockOpen(false);
            setNotice(
              `Đã mở khóa tài khoản bệnh nhân ${targetName} (${targetCode}).`,
            );
            await lookupPatient(targetCode, { clearCurrent: false });
          }}
        />
      )}

      {resetPwConfirmOpen && patient && (
        <ConfirmAccountActionModal
          title="Cấp mật khẩu tạm thời cho bệnh nhân"
          description={`Xác nhận đặt lại mật khẩu tạm thời cho bệnh nhân ${patient.fullName} (${patient.patientCode})?`}
          warning="Mật khẩu hiện tại sẽ bị thay thế, toàn bộ phiên đăng nhập sẽ bị thu hồi và bệnh nhân phải đổi mật khẩu ở lần đăng nhập kế tiếp."
          confirmLabel="Cấp mật khẩu tạm thời"
          confirmVariant="danger"
          onClose={() => setResetPwConfirmOpen(false)}
          onConfirm={async () => {
            const targetCode = patient.patientCode;
            const targetName = patient.fullName;
            const response =
              await adminAccountService.resetPatientPassword(targetCode);
            setResetPwConfirmOpen(false);
            setTempPasswordModal({
              patientCode: response.patientCode,
              fullName: targetName,
              temporaryPassword: response.temporaryPassword,
            });
            setNotice(
              `Đã cấp mật khẩu tạm thời mới cho bệnh nhân ${targetName} (${targetCode}).`,
            );
            await lookupPatient(targetCode, { clearCurrent: false });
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
            setNotice(
              `Đã đặt lại xác thực 2 bước (MFA) cho bệnh nhân ${targetName} (${targetCode}). Bệnh nhân sẽ phải thiết lập lại MFA ở lần đăng nhập kế tiếp.`,
            );
            await lookupPatient(targetCode, { clearCurrent: false });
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
    </section>
  );
}

export default PatientAccountPanel;

