import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import MfaModal from "@/components/auth/MfaModal";
import Button from "@/components/ui/Button";
import {
  AlertCircle,
  ArrowRight,
  Lock,
  ShieldCheck,
} from "@/components/ui/Icon";
import { PasswordInput } from "@/components/ui/PasswordInput";
import { TextInput } from "@/components/ui/TextInput";
import { useAuth } from "@/hooks/useAuth";
import { ApiError, getErrorMessage } from "@/services/apiError";
import { authService } from "@/services/authService";
import type { AuthTokenResponse, MfaStep } from "@/types/auth";
import { backendRoleToUserRole } from "@/utils/jwt";
import {
  getDashboardPathForRole,
  getPendingAuthRedirect,
  setPendingAuthRedirect,
} from "@/utils/session";

interface PendingMfaChallenge {
  identifier: string;
  mfaToken: string;
  nextStep: MfaStep;
}

export interface AuthLoginShellProps {
  portal: "patient" | "internal";
  brandBadge?: ReactNode;
  brandTitle: string;
  brandSubtitle: string;
  brandIcon: ReactNode;
  brandIconClassName?: string;
  heading: string;
  subheading: string;
  usernameLabel: string;
  usernamePlaceholder: string;
  submitLabel: string;
  quickFillSection?: ReactNode;
  selectedQuickFillLabel?: string;
  secondaryAction: ReactNode;
  footerLink?: ReactNode;
  username: string;
  password: string;
  onUsernameChange: (value: string) => void;
  onPasswordChange: (value: string) => void;
  extraModals?: ReactNode;
  onAttemptClearError?: number;
}

export function AuthLoginShell({
  portal,
  brandBadge,
  brandTitle,
  brandSubtitle,
  brandIcon,
  brandIconClassName = "bg-brand-deep text-surface",
  heading,
  subheading,
  usernameLabel,
  usernamePlaceholder,
  submitLabel,
  quickFillSection,
  selectedQuickFillLabel,
  secondaryAction,
  footerLink,
  username,
  password,
  onUsernameChange,
  onPasswordChange,
  extraModals,
  onAttemptClearError,
}: AuthLoginShellProps) {
  const navigate = useNavigate();
  const location = useLocation();
  const { isAuthenticated, user, completeAuthSession } = useAuth();

  const currentClearSignal = onAttemptClearError ?? 0;
  const [errorState, setErrorState] = useState<{
    message: string;
    isLocked: boolean;
    signal: number;
  } | null>(null);
  const activeError =
    errorState && errorState.signal === currentClearSignal ? errorState : null;
  const error = activeError?.message || "";
  const isLockedError = activeError?.isLocked || false;

  const [submitting, setSubmitting] = useState(false);
  const [pendingMfa, setPendingMfa] = useState<PendingMfaChallenge | null>(
    null,
  );

  const locationState = location.state as {
    passwordChangedNotice?: string;
  } | null;
  const [persistedPasswordNotice] = useState<string | null>(
    () =>
      locationState?.passwordChangedNotice ??
      getPendingAuthRedirect()?.passwordChangedNotice ??
      null,
  );
  const passwordChangedNotice =
    locationState?.passwordChangedNotice ?? persistedPasswordNotice;

  useEffect(() => {
    setPendingAuthRedirect(null);
  }, []);

  useEffect(() => {
    if (isAuthenticated && user) {
      navigate(getDashboardPathForRole(user.role), { replace: true });
    }
  }, [isAuthenticated, user, navigate]);

  const handleAuthenticated = (tokens: AuthTokenResponse) => {
    const identifier = pendingMfa?.identifier || username.trim();
    const loggedInUser = completeAuthSession(tokens, identifier);
    setPendingMfa(null);
    const targetRole =
      loggedInUser?.role ?? backendRoleToUserRole(tokens.role);
    navigate(getDashboardPathForRole(targetRole), { replace: true });
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submitting) return;

    const identifier = username.trim();
    if (!identifier || !password) return;

    setErrorState(null);
    setSubmitting(true);

    try {
      const response =
        portal === "internal"
          ? await authService.loginStaff({ identifier, password })
          : await authService.loginPatient({ identifier, password });

      setPendingMfa({
        identifier,
        mfaToken: response.mfaToken,
        nextStep: response.nextStep,
      });
    } catch (err) {
      const isLocked =
        err instanceof ApiError &&
        (err.status === 423 || err.errorCode === "AUTH_002");
      setErrorState({
        message: getErrorMessage(err),
        isLocked,
        signal: currentClearSignal,
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-canvas px-4 py-10 sm:px-6">
      <div className="w-full max-w-xl">
        <div className="mb-7 flex flex-col items-center gap-3 text-center">
          {brandBadge}
          <div className="flex items-center gap-3 text-left">
            {brandIconClassName === "" ? (
              brandIcon
            ) : (
              <div
                className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl shadow-clinical-xs ${brandIconClassName}`}
              >
                {brandIcon}
              </div>
            )}
            <div>
              <p className="heading-page text-text-primary">{brandTitle}</p>
              <p className="caption-meta text-text-muted">{brandSubtitle}</p>
            </div>
          </div>
        </div>

        <section
          aria-labelledby="login-heading"
          className="rounded-2xl border border-border-subtle bg-surface shadow-clinical-md"
        >
          <div className="p-6 sm:p-8">
            <h1 id="login-heading" className="display-kpi text-text-primary">
              {heading}
            </h1>
            <p className="body-clinical mt-1.5 text-text-muted">{subheading}</p>

            {passwordChangedNotice && (
              <div
                role="status"
                className="body-clinical mt-4 flex items-start gap-2 rounded-lg border border-normal/30 bg-normal-bg p-3 text-normal"
              >
                <ShieldCheck
                  aria-hidden="true"
                  strokeWidth={1.75}
                  className="mt-0.5 h-5 w-5 shrink-0"
                />
                <p>{passwordChangedNotice}</p>
              </div>
            )}

            {quickFillSection && (
              <>
                <div className="mt-5">{quickFillSection}</div>
                <div className="my-6 flex items-center gap-3">
                  <div className="h-px flex-1 bg-border-subtle" />
                  <span className="caption-meta text-text-muted uppercase">
                    Hoặc nhập thông tin
                  </span>
                  <div className="h-px flex-1 bg-border-subtle" />
                </div>
              </>
            )}

            <form
              onSubmit={handleSubmit}
              noValidate
              className={quickFillSection ? "space-y-4" : "mt-6 space-y-4"}
            >
              <TextInput
                id="login-username"
                name="username"
                type="text"
                autoComplete="username"
                label={usernameLabel}
                placeholder={usernamePlaceholder}
                value={username}
                disabled={submitting}
                onChange={(event) => {
                  onUsernameChange(event.target.value);
                  setErrorState(null);
                }}
              />

              <PasswordInput
                id="login-password"
                name="password"
                label="Mật khẩu"
                placeholder="Nhập mật khẩu"
                value={password}
                disabled={submitting}
                onChange={(event) => {
                  onPasswordChange(event.target.value);
                  setErrorState(null);
                }}
              />

              <div className="flex flex-wrap items-center justify-end gap-3">
                {secondaryAction}
              </div>

              {error && (
                <div
                  id={isLockedError ? "lockout-message" : "login-error"}
                  role="alert"
                  className="body-clinical flex items-start gap-2.5 rounded-lg border border-cpoe-block-border bg-cpoe-block-bg p-3.5 text-cpoe-block"
                >
                  {isLockedError ? (
                    <Lock
                      aria-hidden="true"
                      strokeWidth={1.75}
                      className="mt-0.5 h-5 w-5 shrink-0"
                    />
                  ) : (
                    <AlertCircle
                      aria-hidden="true"
                      strokeWidth={1.75}
                      className="mt-0.5 h-5 w-5 shrink-0"
                    />
                  )}
                  <p>{error}</p>
                </div>
              )}

              <Button
                type="submit"
                fullWidth
                size="lg"
                disabled={submitting || !username.trim() || !password}
              >
                {submitting ? "Đang xác thực…" : submitLabel}
                <ArrowRight
                  aria-hidden="true"
                  strokeWidth={1.75}
                  className="h-4 w-4"
                />
              </Button>
            </form>

            {selectedQuickFillLabel && (
              <p className="caption-meta mt-5 text-center text-text-muted">
                {selectedQuickFillLabel}
              </p>
            )}
          </div>
        </section>

        <footer className="mt-6 space-y-3 text-center">
          <div className="caption-meta flex items-center justify-center gap-2 text-text-muted">
            <ShieldCheck
              aria-hidden="true"
              strokeWidth={1.75}
              className="h-4 w-4 shrink-0"
            />
            <p>
              Hệ thống Quản lý Bệnh viện &amp; Bệnh nhân HPMS - Tiêu chuẩn bảo
              mật TLS 1.3
            </p>
          </div>
          {footerLink}
        </footer>
      </div>

      {extraModals}

      {pendingMfa && (
        <MfaModal
          key={pendingMfa.mfaToken}
          identifier={pendingMfa.identifier}
          mfaToken={pendingMfa.mfaToken}
          nextStep={pendingMfa.nextStep}
          onCancel={() => setPendingMfa(null)}
          onAuthenticated={handleAuthenticated}
        />
      )}
    </main>
  );
}

export default AuthLoginShell;
