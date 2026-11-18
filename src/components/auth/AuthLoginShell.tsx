import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { useNavigate } from "react-router-dom";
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
import type { AuthUser } from "@/types/account";
import {
  MFA_ROLES,
  resolveDemoAccount,
  type DemoUserEntry,
} from "@/utils/demoUsers";
import {
  completeMfaSetup,
  readMfaState,
  requireMfaSetup,
} from "@/utils/mfaLifecycle";
import { verifyPatientPassword } from "@/utils/patientPassword";
import { getDashboardPathForRole, writeDemoSession } from "@/utils/session";

interface Attempt {
  failures: number;
  lockedUntil: number;
}

const ATTEMPTS_KEY = "hpms-login-attempts";
const MFA_DEMO_SYNC_KEY = "hpms-mfa-demo-sync-v2";
const MFA_DEMO_ACCOUNTS_TO_SYNC = ["NV-26-004", "BN-26-0001", "BN-26-0089"];

function readAttempts(): Record<string, Attempt> {
  try {
    const value = JSON.parse(localStorage.getItem(ATTEMPTS_KEY) || "{}");
    return Object.fromEntries(
      Object.entries(value).filter((entry): entry is [string, Attempt] => {
        const attempt = entry[1] as Attempt | null;
        return (
          !!attempt &&
          Number.isFinite(attempt.failures) &&
          Number.isFinite(attempt.lockedUntil)
        );
      }),
    );
  } catch {
    return {};
  }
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
  isAccountAllowed: (entry: DemoUserEntry) => string | null;
  errorExtras?: ReactNode;
  extraModals?: ReactNode;
  onAttemptClearError?: number;
}

export function AuthLoginShell({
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
  isAccountAllowed,
  errorExtras,
  extraModals,
  onAttemptClearError,
}: AuthLoginShellProps) {
  const navigate = useNavigate();
  const [remember, setRemember] = useState(true);
  const currentClearSignal = onAttemptClearError ?? 0;
  const [errorState, setErrorState] = useState<{
    message: string;
    wrongPortal: boolean;
    signal: number;
  } | null>(null);
  const activeError =
    errorState && errorState.signal === currentClearSignal ? errorState : null;
  const error = activeError?.message || "";
  const wrongPortalNotice = activeError?.wrongPortal || false;
  const [attempts, setAttempts] = useState(readAttempts);
  const [now, setNow] = useState(Date.now);
  const [pendingMfa, setPendingMfa] = useState<AuthUser | null>(null);

  const resolved = resolveDemoAccount(username);
  const canonicalAccount =
    resolved?.accountKey || username.trim().toLowerCase() || "";

  const lockedUntil = canonicalAccount
    ? attempts[canonicalAccount]?.lockedUntil || 0
    : 0;
  const secondsLeft = Math.max(0, Math.ceil((lockedUntil - now) / 1000));
  const countdown = `${Math.floor(secondsLeft / 60)
    .toString()
    .padStart(2, "0")}:${(secondsLeft % 60).toString().padStart(2, "0")}`;

  useEffect(() => {
    try {
      if (localStorage.getItem(MFA_DEMO_SYNC_KEY) === "done") return;
      MFA_DEMO_ACCOUNTS_TO_SYNC.forEach(requireMfaSetup);
      localStorage.setItem(MFA_DEMO_SYNC_KEY, "done");
    } catch {
      // The demo remains usable when browser storage is unavailable.
    }
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(ATTEMPTS_KEY, JSON.stringify(attempts));
    } catch {
      // The preview still works when browser storage is unavailable.
    }
  }, [attempts]);

  useEffect(() => {
    if (!lockedUntil) return;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [lockedUntil]);

  const routeAfterAuth = (user: AuthUser) => {
    writeDemoSession(user);
    navigate(getDashboardPathForRole(user.role), { replace: true });
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const timestamp = Date.now();
    setNow(timestamp);
    setErrorState(null);

    if (!canonicalAccount) return;
    if ((attempts[canonicalAccount]?.lockedUntil || 0) > timestamp) return;

    if (!resolved) {
      setErrorState({
        message: "Tên đăng nhập hoặc mã định danh không tồn tại.",
        wrongPortal: false,
        signal: currentClearSignal,
      });
      return;
    }

    const portalRejection = isAccountAllowed(resolved.entry);
    if (portalRejection) {
      setErrorState({
        message: portalRejection,
        wrongPortal: true,
        signal: currentClearSignal,
      });
      return;
    }

    const passwordValid =
      resolved.entry.user.role === "patient"
        ? await verifyPatientPassword(password, resolved.entry.password)
        : resolved.entry.password === password;

    if (!passwordValid) {
      const previous = attempts[canonicalAccount];
      const failures =
        (previous?.lockedUntil ? 0 : previous?.failures || 0) + 1;
      setAttempts((current) => ({
        ...current,
        [canonicalAccount]: {
          failures,
          lockedUntil: failures >= 5 ? timestamp + 15 * 60 * 1000 : 0,
        },
      }));
      if (failures < 5) {
        setErrorState({
          message:
            "Tên đăng nhập hoặc mật khẩu không chính xác. Vui lòng thử lại.",
          wrongPortal: false,
          signal: currentClearSignal,
        });
      }
      return;
    }

    const next = { ...attempts };
    delete next[canonicalAccount];
    try {
      localStorage.setItem(ATTEMPTS_KEY, JSON.stringify(next));
    } catch {
      // Clear in-memory counter even when storage is unavailable.
    }
    setAttempts(next);

    if (MFA_ROLES.has(resolved.entry.user.role)) {
      setPendingMfa(resolved.entry.user);
    } else {
      routeAfterAuth(resolved.entry.user);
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
                onChange={(event) => {
                  onPasswordChange(event.target.value);
                  setErrorState(null);
                }}
              />

              <div className="flex flex-wrap items-center justify-between gap-3">
                <label className="caption-meta flex cursor-pointer items-center gap-2 text-text-secondary sm:text-sm">
                  <input
                    type="checkbox"
                    checked={remember}
                    onChange={(event) => setRemember(event.target.checked)}
                    className="h-4 w-4 cursor-pointer rounded-[var(--radius-xs)] border-border-strong accent-brand-deep"
                  />
                  Ghi nhớ phiên đăng nhập
                </label>
                {secondaryAction}
              </div>

              {error && !secondsLeft && (
                <div
                  id="login-error"
                  role="alert"
                  className="body-clinical flex items-start gap-2 rounded-lg border border-cpoe-block-border bg-cpoe-block-bg p-3 text-cpoe-block"
                >
                  <AlertCircle
                    aria-hidden="true"
                    strokeWidth={1.75}
                    className="mt-0.5 h-5 w-5 shrink-0"
                  />
                  <div className="space-y-1">
                    <p>{error}</p>
                    {wrongPortalNotice && errorExtras}
                  </div>
                </div>
              )}

              <Button
                type="submit"
                fullWidth
                size="lg"
                disabled={!username.trim() || !password || secondsLeft > 0}
              >
                {submitLabel}
                <ArrowRight
                  aria-hidden="true"
                  strokeWidth={1.75}
                  className="h-4 w-4"
                />
              </Button>

              {secondsLeft > 0 && (
                <div
                  id="lockout-message"
                  role="alert"
                  className="body-clinical flex items-start gap-3 rounded-lg border border-cpoe-block-border bg-cpoe-block-bg p-4 text-cpoe-block"
                >
                  <Lock
                    aria-hidden="true"
                    strokeWidth={1.75}
                    className="mt-0.5 h-5 w-5 shrink-0"
                  />
                  <p>
                    Tài khoản bị tạm khóa 15 phút do nhập sai mật khẩu quá 5 lần
                    liên tiếp. Thời gian mở khóa còn lại:{" "}
                    <strong className="mono-data">{countdown}</strong>. Liên hệ
                    Quản trị viên để được mở khóa sớm.
                  </p>
                </div>
              )}
            </form>

            {selectedQuickFillLabel && (
              <p className="caption-meta mt-5 text-center text-text-muted">
                Thông tin tài khoản minh họa đã được điền cho{" "}
                <strong className="text-text-secondary">
                  {selectedQuickFillLabel}
                </strong>
                .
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
          key={pendingMfa.id}
          user={pendingMfa}
          requireSetup={readMfaState(pendingMfa.id).needsSetup}
          onSetupCompleted={() => completeMfaSetup(pendingMfa.id)}
          onCancel={() => setPendingMfa(null)}
          onVerified={() => routeAfterAuth(pendingMfa)}
        />
      )}
    </main>
  );
}

export default AuthLoginShell;
