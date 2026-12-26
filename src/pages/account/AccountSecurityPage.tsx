import {
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
} from "react";
import {
  Link,
  useLocation,
  useNavigate,
  useSearchParams,
} from "react-router-dom";
import { NewRecoveryCodesModal } from "@/components/auth/RecoveryCodesModals";
import { RecoveryConfirmDialog } from "@/components/security/RecoveryCodesDialogs";
import { SecurityHeader } from "@/components/security/SecurityHeader";
import Button from "@/components/ui/Button";
import {
  ArrowLeft,
  Check,
  Edit3,
  Info,
  Key,
  Lock,
  Shield,
  Upload,
} from "@/components/ui/Icon";
import { Notice } from "@/components/ui/Notice";
import { PasswordInput } from "@/components/ui/PasswordInput";
import TextInput from "@/components/ui/TextInput";
import { useToast } from "@/components/ui/useToast";
import { useAuth } from "@/hooks/useAuth";
import { PATHS } from "@/router/paths";
import { getDetailedErrorMessage, isAbortError } from "@/services/apiError";
import { authService } from "@/services/authService";
import { clearSession, setSessionProfileHint } from "@/services/tokenStore";
import type { OwnAccountProfileResponse } from "@/types/auth";
import {
  PASSWORD_REQUIREMENTS_MESSAGE,
  validatePasswordChangeInput,
} from "@/utils/passwordPolicy";
import {
  getDashboardPathForRole,
  getLoginPathForRole,
  resolveSecurityContext,
  setPendingAuthRedirect,
} from "@/utils/session";

export default function AccountSecurityPage() {
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [generatedCodes, setGeneratedCodes] = useState<string[] | null>(null);
  const [notice, setNotice] = useState("");
  const [recoveryError, setRecoveryError] = useState("");
  const [lastRegeneratedCount, setLastRegeneratedCount] = useState<
    number | null
  >(null);

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [changingPassword, setChangingPassword] = useState(false);
  const [passwordError, setPasswordError] = useState("");
  const [loggingOutAll, setLoggingOutAll] = useState(false);

  const [ownProfile, setOwnProfile] =
    useState<OwnAccountProfileResponse | null>(null);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [failedAvatarUrl, setFailedAvatarUrl] = useState<string | null>(null);
  const [editingProfile, setEditingProfile] = useState(false);
  const [editPhone, setEditPhone] = useState("");
  const [editAddress, setEditAddress] = useState("");
  const [savingProfile, setSavingProfile] = useState(false);
  const avatarInputRef = useRef<HTMLInputElement | null>(null);
  const toast = useToast();

  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const { user: sessionUser, claims, logout } = useAuth();

  const sessionUserId = sessionUser?.id ?? null;

  useEffect(() => {
    if (!sessionUserId) return;
    const controller = new AbortController();
    void authService
      .getOwnProfile({ signal: controller.signal })
      .then((profile) => {
        if (controller.signal.aborted) return;
        setOwnProfile(profile);
        setEditAddress(profile.address ?? "");
        setSessionProfileHint({
          displayName: profile.fullName || profile.username,
          avatarUrl: profile.avatarUrl ?? null,
        });
      })
      .catch((err) => {
        if (isAbortError(err) || controller.signal.aborted) return;
      });
    return () => controller.abort();
  }, [sessionUserId]);

  const handleAvatarFileChange = async (
    event: ChangeEvent<HTMLInputElement>,
  ) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file || uploadingAvatar) return;
    setUploadingAvatar(true);
    try {
      const updated = await authService.uploadOwnAvatar(file);
      setOwnProfile(updated);
      setFailedAvatarUrl(null);
      setSessionProfileHint({
        displayName: updated.fullName || updated.username,
        avatarUrl: updated.avatarUrl ?? null,
      });
      toast.show("Đã cập nhật ảnh đại diện thành công.");
    } catch (err) {
      toast.show(getDetailedErrorMessage(err), "error");
    } finally {
      setUploadingAvatar(false);
    }
  };

  const handleProfileSave = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (savingProfile || !ownProfile) return;

    const cleanPhone = editPhone.replace(/\D/g, "");
    const cleanAddress = editAddress.trim();
    const payload: { phoneNumber?: string; address?: string } = {};

    if (cleanPhone) {
      if (!/^0\d{9}$/.test(cleanPhone)) {
        toast.show(
          "Số điện thoại phải gồm đúng 10 chữ số bắt đầu bằng 0.",
          "error",
        );
        return;
      }
      payload.phoneNumber = cleanPhone;
    }

    if (cleanAddress !== (ownProfile.address ?? "")) {
      if (!cleanAddress) {
        toast.show("Địa chỉ liên hệ không được để trống.", "error");
        return;
      }
      if (cleanAddress.length > 255) {
        toast.show("Địa chỉ liên hệ không được vượt quá 255 ký tự.", "error");
        return;
      }
      payload.address = cleanAddress;
    }

    if (Object.keys(payload).length === 0) {
      toast.show("Bạn chưa thay đổi thông tin nào.", "error");
      return;
    }

    setSavingProfile(true);
    try {
      const updated = await authService.updateOwnProfile(payload);
      setOwnProfile(updated);
      setEditPhone("");
      setEditAddress(updated.address ?? "");
      setEditingProfile(false);
      toast.show("Đã cập nhật thông tin cá nhân thành công.");
    } catch (err) {
      toast.show(getDetailedErrorMessage(err), "error");
    } finally {
      setSavingProfile(false);
    }
  };

  const locationState = location.state as {
    from?: string;
    role?: string;
  } | null;

  const preferPatient =
    searchParams.get("role") === "patient" ||
    searchParams.get("from") === "patient" ||
    locationState?.from === PATHS.PATIENT.PORTAL ||
    locationState?.role === "patient";

  const activeContext = resolveSecurityContext(
    sessionUser,
    undefined,
    preferPatient,
  );
  const departmentLabel = activeContext.isPatient
    ? "Hồ sơ sức khỏe cá nhân"
    : Array.isArray(claims?.khoaPhongIds) && claims.khoaPhongIds.length > 0
      ? claims.khoaPhongIds.join(", ")
      : activeContext.department;

  const activeProfile = {
    displayName: activeContext.displayName,
    username: activeContext.username,
    department: departmentLabel,
    initials: activeContext.initials,
  };

  const loginPath = getLoginPathForRole(activeContext.role);
  const backTarget = activeContext.hasActiveSession
    ? getDashboardPathForRole(activeContext.role)
    : loginPath;
  const backLabel = activeContext.isPatient
    ? "Quay lại Cổng bệnh nhân"
    : activeContext.role === "paraclinical_tech"
      ? "Quay lại Hàng đợi CLS"
      : activeContext.hasActiveSession
        ? "Quay lại Không gian làm việc"
        : "Quay lại đăng nhập";

  const handlePasswordSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (changingPassword) return;
    setPasswordError("");

    const validationError = validatePasswordChangeInput(
      currentPassword,
      newPassword,
      confirmPassword,
    );
    if (validationError) {
      setPasswordError(validationError);
      toast.show(validationError, "error");
      return;
    }

    setChangingPassword(true);
    try {
      await authService.changePassword({ currentPassword, newPassword });
      const passwordChangedNotice =
        "Đổi mật khẩu thành công. Vui lòng đăng nhập lại bằng mật khẩu mới.";
      setPendingAuthRedirect({
        to: loginPath,
        passwordChangedNotice,
      });
      clearSession({ broadcast: true });
      navigate(loginPath, {
        replace: true,
        state: { passwordChangedNotice },
      });
    } catch (err) {
      const msg = getDetailedErrorMessage(err);
      setPasswordError(msg);
      toast.show(msg, "error");
    } finally {
      setChangingPassword(false);
    }
  };

  const avatarUrl = ownProfile?.avatarUrl ?? sessionUser?.avatar ?? null;

  return (
    <div className="min-h-screen bg-canvas">
      <SecurityHeader profile={activeProfile} />
      {toast.node}
      <main className="mx-auto max-w-6xl px-4 py-7 sm:px-8 sm:py-10">
        <nav
          aria-label="Đường dẫn"
          className="caption-meta mb-8 flex items-center gap-2 text-text-muted"
        >
          {activeContext.isPatient && (
            <>
              <Link
                to={PATHS.PATIENT.PORTAL}
                className="rounded hover:text-brand-deep"
              >
                Cổng bệnh nhân
              </Link>
              <span aria-hidden="true">/</span>
            </>
          )}
          <span aria-current="page" className="font-medium text-text-secondary">
            Hồ sơ &amp; Bảo mật tài khoản
          </span>
        </nav>
        <div className="mb-8 flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="display-kpi text-text-primary">
              Hồ sơ &amp; Bảo mật tài khoản
            </h1>
          </div>
          <Link
            to={backTarget}
            className="label-ui inline-flex min-h-11 items-center gap-2 rounded-lg px-3 text-brand-deep transition-colors hover:bg-brand-surface"
          >
            <ArrowLeft strokeWidth={1.8} className="h-4 w-4" />
            {backLabel}
          </Link>
        </div>

        <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_300px]">
          <div className="space-y-6">
            <section
              aria-label="Thông tin tài khoản"
              className="space-y-5 rounded-xl border border-border-subtle bg-surface p-5 shadow-clinical-xs sm:p-6"
            >
              <div className="flex flex-wrap items-center gap-4">
                <div className="relative shrink-0">
                  {avatarUrl && avatarUrl !== failedAvatarUrl ? (
                    <img
                      src={avatarUrl}
                      alt={ownProfile?.fullName || activeProfile.displayName}
                      onError={() => setFailedAvatarUrl(avatarUrl)}
                      className="h-16 w-16 rounded-2xl border border-border-subtle object-cover shadow-clinical-xs"
                    />
                  ) : (
                    <span
                      aria-hidden="true"
                      className="heading-section flex h-16 w-16 items-center justify-center rounded-2xl bg-brand-surface font-bold text-brand-deep"
                    >
                      {activeProfile.initials}
                    </span>
                  )}
                  {activeContext.hasActiveSession && (
                    <>
                      <input
                        ref={avatarInputRef}
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        className="sr-only"
                        aria-label="Chọn ảnh đại diện mới"
                        onChange={(e) => void handleAvatarFileChange(e)}
                      />
                      <button
                        type="button"
                        disabled={uploadingAvatar}
                        onClick={() => avatarInputRef.current?.click()}
                        title="Đổi ảnh đại diện (JPEG, PNG, WebP ≤ 5 MB)"
                        aria-label="Đổi ảnh đại diện"
                        className="absolute -bottom-1.5 -right-1.5 flex h-7 w-7 cursor-pointer items-center justify-center rounded-full border border-border-subtle bg-surface text-brand-deep shadow-clinical-sm transition-colors hover:bg-brand-surface disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        <Upload aria-hidden="true" className="h-3.5 w-3.5" />
                      </button>
                    </>
                  )}
                </div>

                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="heading-section text-text-primary">
                      {ownProfile?.fullName || activeProfile.displayName}
                    </h2>
                    <span
                      className={`label-ui rounded-full border px-3 py-0.5 ${activeContext.roleBadgeClass}`}
                    >
                      {activeContext.roleLabel}
                    </span>
                  </div>
                  <p className="body-clinical mt-1 break-words text-text-muted">
                    {activeProfile.username && (
                      <>
                        <span className="mono-data">
                          {activeProfile.username}
                        </span>
                        {ownProfile?.staffId && (
                          <>
                            {" "}
                            ·{" "}
                            <span className="mono-data">
                              {ownProfile.staffId}
                            </span>
                          </>
                        )}{" "}
                        ·{" "}
                      </>
                    )}
                    {ownProfile && ownProfile.departments.length > 0
                      ? ownProfile.departments
                          .map((dep) => dep.name)
                          .join(", ")
                      : activeProfile.department}
                  </p>
                </div>

                {activeContext.hasActiveSession && (
                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      disabled={uploadingAvatar}
                      onClick={() => avatarInputRef.current?.click()}
                    >
                      <Upload aria-hidden="true" className="h-3.5 w-3.5" />
                      {uploadingAvatar ? "Đang tải ảnh..." : "Đổi ảnh đại diện"}
                    </Button>
                    {ownProfile?.editableContact && !editingProfile && (
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        className="border border-border-subtle"
                        onClick={() => {
                          setEditPhone("");
                          setEditAddress(ownProfile.address ?? "");
                          setEditingProfile(true);
                        }}
                      >
                        <Edit3 aria-hidden="true" className="h-3.5 w-3.5" />
                        Chỉnh sửa thông tin
                      </Button>
                    )}
                  </div>
                )}
              </div>

              {ownProfile && !activeContext.isPatient && (
                <div className="border-t border-border-subtle pt-4">
                  {editingProfile ? (
                    <form
                      onSubmit={(e) => void handleProfileSave(e)}
                      className="space-y-4 rounded-xl border border-border-subtle bg-canvas p-4"
                    >
                      <div className="text-xs text-text-muted">
                        Các thông tin định danh hành chính (Họ tên, Ngày sinh,
                        CCCD, Vai trò, Khoa/Phòng) do Quản trị viên quản lý. Bạn
                        có thể tự cập nhật số điện thoại và địa chỉ liên hệ.
                      </div>
                      <div className="grid gap-4 sm:grid-cols-2">
                        <TextInput
                          name="phoneNumber"
                          label="Số điện thoại mới (để trống nếu giữ nguyên)"
                          inputMode="numeric"
                          placeholder={
                            ownProfile.phoneNumberMasked || "090xxxxxxx"
                          }
                          value={editPhone}
                          disabled={savingProfile}
                          onChange={(e) =>
                            setEditPhone(
                              e.target.value.replace(/\D/g, "").slice(0, 10),
                            )
                          }
                        />
                        <TextInput
                          name="address"
                          label="Địa chỉ liên hệ"
                          maxLength={255}
                          placeholder="Số nhà, đường, phường/xã, quận/huyện, tỉnh/thành phố"
                          value={editAddress}
                          disabled={savingProfile}
                          onChange={(e) => setEditAddress(e.target.value)}
                        />
                      </div>
                      <div className="flex justify-end gap-2">
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          disabled={savingProfile}
                          onClick={() => setEditingProfile(false)}
                        >
                          Hủy
                        </Button>
                        <Button
                          type="submit"
                          size="sm"
                          disabled={savingProfile}
                        >
                          {savingProfile ? "Đang lưu..." : "Lưu thay đổi"}
                        </Button>
                      </div>
                    </form>
                  ) : (
                    <dl className="grid gap-3 text-xs sm:grid-cols-3">
                      <div className="rounded-lg border border-border-subtle bg-canvas px-3.5 py-2.5">
                        <dt className="font-medium text-text-muted">
                          Số điện thoại
                        </dt>
                        <dd className="mt-1 font-mono text-sm font-semibold text-text-primary">
                          {ownProfile.phoneNumberMasked || "Chưa cập nhật"}
                        </dd>
                      </div>
                      <div className="rounded-lg border border-border-subtle bg-canvas px-3.5 py-2.5">
                        <dt className="font-medium text-text-muted">CCCD</dt>
                        <dd className="mt-1 font-mono text-sm font-semibold text-text-primary">
                          {ownProfile.citizenIdMasked || "Chưa cập nhật"}
                        </dd>
                      </div>
                      <div className="rounded-lg border border-border-subtle bg-canvas px-3.5 py-2.5 sm:col-span-3">
                        <dt className="font-medium text-text-muted">
                          Địa chỉ liên hệ
                        </dt>
                        <dd className="mt-1 text-sm font-medium text-text-primary">
                          {ownProfile.address || "Chưa cập nhật"}
                        </dd>
                      </div>
                    </dl>
                  )}
                </div>
              )}
            </section>

            <section
              aria-labelledby="mfa-heading"
              className="overflow-hidden rounded-xl border border-border-subtle bg-surface shadow-clinical-xs"
            >
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border-subtle p-5 sm:px-6">
                <h2
                  id="mfa-heading"
                  className="heading-section flex items-center gap-3"
                >
                  <Shield
                    strokeWidth={1.8}
                    className="h-5 w-5 text-brand-deep"
                  />
                  Xác thực 2 bước (MFA)
                </h2>
                <span className="label-ui inline-flex items-center gap-1.5 rounded-full border border-normal/20 bg-normal-bg px-3 py-1.5 text-normal-deep">
                  <Check strokeWidth={1.8} className="h-3.5 w-3.5" />
                  Đang hoạt động
                </span>
              </div>
              <div className="space-y-6 p-5 sm:p-6">
                <div className="flex items-start gap-4">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-canvas text-brand-deep">
                    <Key strokeWidth={1.8} className="h-5 w-5" />
                  </span>
                  <div>
                    <h3 className="heading-card text-text-primary">
                      Mã khôi phục
                    </h3>
                    <p className="body-clinical mt-2 text-text-muted">
                      Dùng mã khôi phục khi bạn mất thiết bị hoặc không thể truy
                      cập ứng dụng xác thực. Mỗi mã chỉ được sử dụng một lần.
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-5 rounded-xl border border-border-subtle bg-canvas p-5">
                  <div className="min-w-0 flex-1">
                    {lastRegeneratedCount !== null ? (
                      <>
                        <p className="body-clinical font-semibold text-text-primary">
                          Đã tạo {lastRegeneratedCount} mã khôi phục mới trong
                          phiên này
                        </p>
                        <p className="caption-meta mt-1.5 text-text-muted">
                          Bộ mã mới đã được xác nhận sao lưu; các mã cũ đã hết
                          hiệu lực.
                        </p>
                      </>
                    ) : (
                      <>
                        <p className="body-clinical font-semibold text-text-primary">
                          Mã khôi phục chỉ hiển thị một lần
                        </p>
                        <p className="caption-meta mt-1.5 text-text-muted">
                          Hệ thống chỉ hiển thị mã một lần khi thiết lập MFA
                          hoặc khi bạn tạo lại bộ mã mới.
                        </p>
                      </>
                    )}
                  </div>
                  <Button
                    disabled={!activeContext.hasActiveSession}
                    onClick={() => {
                      setNotice("");
                      setRecoveryError("");
                      setConfirmOpen(true);
                    }}
                  >
                    Tạo lại mã khôi phục
                  </Button>
                </div>
                <div className="flex items-start gap-3 rounded-xl border border-border-subtle bg-surface px-4 py-3 text-text-secondary">
                  <Info
                    strokeWidth={1.8}
                    className="mt-0.5 h-4 w-4 shrink-0 text-brand-deep"
                  />
                  <p className="body-clinical">
                    Cần chuyển ứng dụng Authenticator sang thiết bị mới hoặc mất
                    quyền truy cập MFA? Liên hệ Quản trị viên bệnh viện để xác
                    minh danh tính và đặt lại MFA.
                  </p>
                </div>
                <div className="caption-meta flex items-start gap-2 text-text-muted">
                  <Info strokeWidth={1.8} className="mt-0.5 h-4 w-4 shrink-0" />
                  <p>
                    Tạo bộ mã mới sẽ vô hiệu hóa toàn bộ mã cũ, kể cả những mã
                    chưa được sử dụng.
                  </p>
                </div>
              </div>
            </section>

            {notice && <Notice tone="success">{notice}</Notice>}
            {recoveryError && <Notice tone="error">{recoveryError}</Notice>}

            <section
              aria-labelledby="change-password-heading"
              className="overflow-hidden rounded-xl border border-border-subtle bg-surface shadow-clinical-xs"
            >
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border-subtle p-5 sm:px-6">
                <h2
                  id="change-password-heading"
                  className="heading-section flex items-center gap-3"
                >
                  <Lock
                    strokeWidth={1.8}
                    className="h-5 w-5 text-brand-deep"
                  />
                  Đổi mật khẩu
                </h2>
              </div>
              <form
                onSubmit={handlePasswordSubmit}
                noValidate
                className="space-y-4 p-5 sm:p-6"
              >
                <PasswordInput
                  id="account-current-password"
                  label="Mật khẩu hiện tại"
                  autoComplete="current-password"
                  disabled={changingPassword || !activeContext.hasActiveSession}
                  value={currentPassword}
                  onChange={(event) => {
                    setCurrentPassword(event.target.value);
                    setPasswordError("");
                  }}
                  required
                />
                <PasswordInput
                  id="account-new-password"
                  label="Mật khẩu mới"
                  autoComplete="new-password"
                  hint={PASSWORD_REQUIREMENTS_MESSAGE}
                  disabled={changingPassword || !activeContext.hasActiveSession}
                  value={newPassword}
                  onChange={(event) => {
                    setNewPassword(event.target.value);
                    setPasswordError("");
                  }}
                  required
                />
                <PasswordInput
                  id="account-confirm-password"
                  label="Xác nhận mật khẩu mới"
                  autoComplete="new-password"
                  disabled={changingPassword || !activeContext.hasActiveSession}
                  value={confirmPassword}
                  onChange={(event) => {
                    setConfirmPassword(event.target.value);
                    setPasswordError("");
                  }}
                  required
                />

                <Notice tone="info">
                  Sau khi đổi mật khẩu, tất cả phiên đăng nhập hiện tại sẽ kết
                  thúc và bạn cần đăng nhập lại bằng mật khẩu mới.
                </Notice>

                {passwordError && (
                  <Notice tone="error">{passwordError}</Notice>
                )}

                <div className="flex justify-end pt-1">
                  <Button
                    type="submit"
                    disabled={
                      changingPassword ||
                      !activeContext.hasActiveSession ||
                      !currentPassword ||
                      !newPassword ||
                      !confirmPassword
                    }
                  >
                    {changingPassword ? "Đang cập nhật…" : "Đổi mật khẩu"}
                  </Button>
                </div>
              </form>
            </section>

            <section className="rounded-xl border border-border-subtle bg-surface p-6 shadow-clinical-xs">
              <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
                <div>
                  <h2 className="heading-section text-text-primary">
                    Phiên đăng nhập trên mọi thiết bị
                  </h2>
                  <p className="body-clinical mt-1 text-text-secondary">
                    Thu hồi toàn bộ phiên đang mở trên các máy tính và trình
                    duyệt khác của tài khoản này.
                  </p>
                </div>
                <Button
                  variant="danger"
                  disabled={loggingOutAll || !activeContext.hasActiveSession}
                  onClick={async () => {
                    if (loggingOutAll) return;
                    setLoggingOutAll(true);
                    try {
                      await logout({ allDevices: true });
                    } catch {
                      // Local session is already cleared by confirmServerLogout.
                    } finally {
                      setLoggingOutAll(false);
                      navigate(loginPath, { replace: true });
                    }
                  }}
                >
                  {loggingOutAll
                    ? "Đang đăng xuất…"
                    : "Đăng xuất tất cả thiết bị"}
                </Button>
              </div>
            </section>
          </div>

          <aside aria-label="Hướng dẫn bảo mật" className="space-y-5">
            <section className="rounded-xl border border-brand-deep/15 bg-brand-surface p-6">
              <span className="mb-4 inline-flex h-10 w-10 items-center justify-center rounded-lg bg-surface text-brand-deep">
                <Shield strokeWidth={1.8} className="h-5 w-5" />
              </span>
              <h2 className="heading-section text-brand-dark">
                Lưu ý bảo mật
              </h2>
              <ul className="body-clinical mt-5 space-y-4 text-text-secondary">
                {[
                  "Không chia sẻ mã xác thực với người khác.",
                  "Lưu mã khôi phục tách biệt với thiết bị xác thực.",
                  "Đăng xuất hoặc khóa màn hình khi rời vị trí làm việc.",
                ].map((text) => (
                  <li key={text} className="flex items-start gap-2">
                    <Check
                      strokeWidth={1.8}
                      className="mt-0.5 h-4 w-4 shrink-0 text-brand-deep"
                    />
                    {text}
                  </li>
                ))}
              </ul>
            </section>
            <p className="caption-meta px-1 text-text-muted">
              Mất thiết bị và không còn mã khôi phục? Liên hệ quản trị viên để
              được hỗ trợ xác minh danh tính và đặt lại MFA.
            </p>
          </aside>
        </div>
      </main>

      {confirmOpen && (
        <RecoveryConfirmDialog
          onClose={() => setConfirmOpen(false)}
          onRegenerated={(codes) => {
            setConfirmOpen(false);
            if (codes.length === 0) {
              setRecoveryError(
                "Máy chủ không trả về mã khôi phục mới. Vui lòng thử lại hoặc liên hệ Quản trị viên.",
              );
              return;
            }
            setGeneratedCodes(codes);
          }}
        />
      )}

      {generatedCodes && generatedCodes.length > 0 && (
        <NewRecoveryCodesModal
          codes={generatedCodes}
          username={activeProfile.username || activeProfile.displayName}
          onDone={() => {
            const count = generatedCodes.length;
            setGeneratedCodes(null);
            setLastRegeneratedCount(count);
            setNotice(
              `Đã tạo lại ${count} mã khôi phục mới và xác nhận sao lưu. Các mã cũ không còn hiệu lực.`,
            );
          }}
        />
      )}
    </div>
  );
}
