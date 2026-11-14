import { useEffect, useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import MfaModal from "@/components/auth/MfaModal";
import PatientPasswordReset from "@/components/auth/PatientPasswordReset";
import {
  AlertCircle,
  ArrowRight,
  Eye,
  EyeOff,
  HeartPulse,
  Lock,
  ShieldCheck,
} from "@/components/ui/Icon";
import { PATHS } from "@/router/paths";
import type { AuthUser, UserRole } from "@/types/account";
import { DEMO_USERS, MFA_ROLES } from "@/utils/demoUsers";
import { completeMfaSetup, readMfaState } from "@/utils/mfaLifecycle";
import { verifyPatientPassword } from "@/utils/patientPassword";

const ROLES: {
  username: string;
  role: UserRole;
  label: string;
}[] = [
  { username: "admin", role: "admin", label: "Quản trị viên" },
  { username: "dat.nguyen", role: "physician", label: "Bác sĩ" },
  { username: "mai.le", role: "nurse", label: "Điều dưỡng" },
  {
    username: "tuan.cls",
    role: "paraclinical_tech",
    label: "KTV Cận lâm sàng",
  },
  { username: "lan.tiepdon", role: "receptionist", label: "Tiếp đón" },
  { username: "bn-26-0001", role: "patient", label: "Bệnh nhân" },
];

interface Attempt {
  failures: number;
  lockedUntil: number;
}

const ATTEMPTS_KEY = "hpms-login-attempts";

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

export function LoginPage() {
  const navigate = useNavigate();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [selected, setSelected] = useState<string | null>(null);
  const [showPassword, setShowPassword] = useState(false);
  const [remember, setRemember] = useState(false);
  const [error, setError] = useState("");
  const [showRecovery, setShowRecovery] = useState(false);
  const [attempts, setAttempts] = useState(readAttempts);
  const [now, setNow] = useState(Date.now);
  const [pendingMfa, setPendingMfa] = useState<AuthUser | null>(null);

  const account = username.trim().toLowerCase();
  const canonicalAccount =
    Object.keys(DEMO_USERS).find(
      (key) =>
        key === account ||
        DEMO_USERS[key].user.id.toLowerCase() === account ||
        `${
          DEMO_USERS[key].user.role === "patient" ? "bn" : "nv"
        }-${DEMO_USERS[key].user.id.toLowerCase()}` === account,
    ) || account;

  const patientRecoveryAllowed =
    (selected === "bn-26-0001" || selected === "bn-26-0089") &&
    DEMO_USERS[canonicalAccount]?.user.role === "patient";
  const lockedUntil = attempts[canonicalAccount]?.lockedUntil || 0;
  const secondsLeft = Math.max(0, Math.ceil((lockedUntil - now) / 1000));
  const countdown = `${Math.floor(secondsLeft / 60)
    .toString()
    .padStart(2, "0")}:${(secondsLeft % 60).toString().padStart(2, "0")}`;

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

  const selectRole = (name: string) => {
    setUsername(name);
    setPassword(DEMO_USERS[name].password);
    setSelected(name);
    setShowPassword(false);
    setShowRecovery(false);
    setError("");
  };

  const authenticate = async (name: string, pass: string) => {
    const entry = Object.prototype.hasOwnProperty.call(DEMO_USERS, name)
      ? DEMO_USERS[name]
      : undefined;
    if (!entry) return "Tên đăng nhập không tồn tại.";
    const passwordValid =
      entry.user.role === "patient"
        ? await verifyPatientPassword(pass, entry.password)
        : entry.password === pass;
    if (!passwordValid) return "Mật khẩu không chính xác.";
    return null;
  };

  const routeAfterAuth = (user: AuthUser) => {
    try {
      sessionStorage.setItem(
        "hpms-demo-session",
        JSON.stringify({ id: user.id, role: user.role }),
      );
    } catch {
      // ignore
    }
    if (user.role === "patient") {
      navigate(PATHS.PATIENT.PORTAL, { replace: true });
    } else if (user.role === "paraclinical_tech") {
      navigate(PATHS.CLINICAL.PARACLINICAL, { replace: true });
    } else {
      navigate(PATHS.ACCOUNT.SECURITY, { replace: true });
    }
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const timestamp = Date.now();
    setNow(timestamp);
    if ((attempts[canonicalAccount]?.lockedUntil || 0) > timestamp) return;
    const result = await authenticate(canonicalAccount, password);
    if (!result) {
      const next = { ...attempts };
      delete next[canonicalAccount];
      try {
        localStorage.setItem(ATTEMPTS_KEY, JSON.stringify(next));
      } catch {
        // Clear the in-memory counter even when storage is unavailable.
      }
      setAttempts(next);
      const entry = DEMO_USERS[canonicalAccount];
      if (MFA_ROLES.has(entry.user.role)) {
        setPendingMfa(entry.user);
      } else {
        routeAfterAuth(entry.user);
      }
      return;
    }
    const previous = attempts[canonicalAccount];
    const failures = (previous?.lockedUntil ? 0 : previous?.failures || 0) + 1;
    setAttempts((current) => ({
      ...current,
      [canonicalAccount]: {
        failures,
        lockedUntil: failures >= 5 ? timestamp + 15 * 60 * 1000 : 0,
      },
    }));
    setError(
      failures >= 5
        ? ""
        : "Tên đăng nhập hoặc mật khẩu không chính xác. Vui lòng thử lại.",
    );
  };

  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-canvas px-4 py-10 sm:px-6">
      <div className="w-full max-w-2xl">
        <div className="mb-7 flex items-center justify-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-brand-deep text-surface shadow-clinical-xs">
            <HeartPulse
              aria-hidden="true"
              strokeWidth={1.75}
              className="h-6 w-6"
            />
          </div>
          <div>
            <p className="font-heading text-lg font-bold leading-tight text-text-primary">
              HPMS
            </p>
            <p className="text-xs text-text-muted">
              Hệ thống Quản lý Bệnh viện &amp; Bệnh nhân
            </p>
          </div>
        </div>

        <section
          aria-labelledby="login-heading"
          className="rounded-2xl border border-border-subtle bg-surface shadow-clinical-md"
        >
          <div className="p-6 sm:p-8">
            <h1
              id="login-heading"
              className="font-heading text-2xl font-bold tracking-tight text-text-primary"
            >
              Đăng nhập hệ thống
            </h1>
            <p className="mt-1 text-sm text-text-muted">
              Chọn vai trò minh họa để đăng nhập nhanh, hoặc nhập thông tin tài
              khoản.
            </p>

            <div className="mt-5">
              <p
                id="role-picker-label"
                className="text-xs font-semibold tracking-wider text-text-muted uppercase"
              >
                Chọn nhanh vai trò demo
              </p>
              <div
                role="group"
                aria-labelledby="role-picker-label"
                className="mt-2.5 grid grid-cols-2 gap-2 sm:grid-cols-3"
              >
                {ROLES.map((item) => {
                  const isCurrent = selected === item.username;
                  return (
                    <button
                      key={item.username}
                      type="button"
                      onClick={() => selectRole(item.username)}
                      aria-pressed={isCurrent}
                      className={`cursor-pointer rounded-lg border px-3 py-2 text-left font-heading text-xs font-semibold transition-all duration-150 select-none ${
                        isCurrent
                          ? "border-brand-primary bg-brand-surface text-brand-deep shadow-clinical-xs"
                          : "border-border-subtle bg-surface text-text-secondary hover:border-brand-deep hover:bg-subsurface"
                      }`}
                    >
                      {item.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="my-6 flex items-center gap-3">
              <div className="h-px flex-1 bg-border-subtle" />
              <span className="text-xs text-text-muted uppercase">
                Hoặc nhập thông tin
              </span>
              <div className="h-px flex-1 bg-border-subtle" />
            </div>

            <form onSubmit={handleSubmit} noValidate className="space-y-4">
              <div>
                <label
                  htmlFor="login-username"
                  className="block font-heading text-xs font-semibold text-text-secondary"
                >
                  Tên đăng nhập / Mã định danh
                </label>
                <input
                  id="login-username"
                  name="username"
                  type="text"
                  autoComplete="username"
                  value={username}
                  onChange={(event) => {
                    setUsername(event.target.value);
                    setSelected(null);
                    setError("");
                  }}
                  placeholder="Nhập tên đăng nhập, mã NV hoặc mã BN"
                  className="mt-1.5 w-full rounded-lg border border-border-strong bg-surface px-3 py-2 text-sm text-text-primary transition-colors focus:border-brand-primary focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="login-password"
                  className="block font-heading text-xs font-semibold text-text-secondary"
                >
                  Mật khẩu
                </label>
                <div className="relative mt-1.5">
                  <input
                    id="login-password"
                    name="password"
                    type={showPassword ? "text" : "password"}
                    autoComplete="current-password"
                    value={password}
                    onChange={(event) => {
                      setPassword(event.target.value);
                      setError("");
                    }}
                    placeholder="Nhập mật khẩu"
                    className="w-full rounded-lg border border-border-strong bg-surface px-3 py-2 pr-10 text-sm text-text-primary transition-colors focus:border-brand-primary focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((value) => !value)}
                    aria-label={
                      showPassword ? "Ẩn mật khẩu" : "Hiển thị mật khẩu"
                    }
                    className="absolute inset-y-0 right-0 flex cursor-pointer items-center pr-3 text-text-muted hover:text-text-primary"
                  >
                    {showPassword ? (
                      <EyeOff
                        aria-hidden="true"
                        strokeWidth={1.75}
                        className="h-5 w-5"
                      />
                    ) : (
                      <Eye
                        aria-hidden="true"
                        strokeWidth={1.75}
                        className="h-5 w-5"
                      />
                    )}
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 text-xs sm:text-sm">
                <label className="flex cursor-pointer items-center gap-2 text-text-secondary">
                  <input
                    type="checkbox"
                    checked={remember}
                    onChange={(event) => setRemember(event.target.checked)}
                    className="h-4 w-4 cursor-pointer rounded-xs border-border-strong accent-brand-deep"
                  />
                  Ghi nhớ phiên đăng nhập
                </label>
                {patientRecoveryAllowed ? (
                  <button
                    type="button"
                    onClick={() => setShowRecovery((value) => !value)}
                    aria-expanded={showRecovery}
                    className="cursor-pointer font-heading font-semibold text-brand-deep hover:underline"
                  >
                    Quên mật khẩu?
                  </button>
                ) : (
                  <p className="text-xs text-text-muted">
                    Quên mật khẩu nhân viên? Liên hệ Quản trị viên để xác minh
                    danh tính.
                  </p>
                )}
              </div>
              {error && !secondsLeft && (
                <div
                  id="login-error"
                  role="alert"
                  className="flex items-start gap-2 rounded-lg border border-cpoe-block-border bg-cpoe-block-bg p-3 text-sm text-cpoe-block"
                >
                  <AlertCircle
                    aria-hidden="true"
                    strokeWidth={1.75}
                    className="h-5 w-5 shrink-0"
                  />
                  <p>{error}</p>
                </div>
              )}

              <button
                type="submit"
                disabled={!username.trim() || !password || secondsLeft > 0}
                className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-lg bg-brand-deep px-4 py-2.5 font-heading text-sm font-semibold text-surface shadow-clinical-xs transition-colors duration-150 hover:bg-brand-dark disabled:cursor-not-allowed disabled:bg-subsurface disabled:text-text-disabled"
              >
                Đăng nhập vào hệ thống
                <ArrowRight
                  aria-hidden="true"
                  strokeWidth={1.75}
                  className="h-4 w-4"
                />
              </button>

              {secondsLeft > 0 && (
                <div
                  id="lockout-message"
                  role="alert"
                  className="flex items-start gap-3 rounded-lg border border-cpoe-block-border bg-cpoe-block-bg p-4 text-sm leading-relaxed text-cpoe-block"
                >
                  <Lock
                    aria-hidden="true"
                    strokeWidth={1.75}
                    className="mt-0.5 h-5 w-5 shrink-0"
                  />
                  <p>
                    Tài khoản bị tạm khóa 15 phút do nhập sai mật khẩu quá 5 lần
                    liên tiếp. Thời gian mở khóa còn lại:{" "}
                    <strong className="font-mono tabular-nums">
                      {countdown}
                    </strong>
                    . Liên hệ Quản trị viên để được mở khóa sớm.
                  </p>
                </div>
              )}
            </form>
            {selected && (
              <p className="mt-5 text-center text-xs text-text-muted">
                Thông tin tài khoản minh họa đã được điền cho vai trò{" "}
                {ROLES.find((role) => role.username === selected)?.label}.
              </p>
            )}
          </div>
        </section>
        <footer className="mt-6 flex items-start justify-center gap-2 text-center text-xs leading-relaxed text-text-muted">
          <ShieldCheck
            aria-hidden="true"
            strokeWidth={1.75}
            className="mt-0.5 h-4 w-4 shrink-0"
          />
          <p>
            Hệ thống Quản lý Bệnh viện &amp; Bệnh nhân HPMS - Tiêu chuẩn bảo mật
            TLS 1.3
          </p>
        </footer>
      </div>
      {showRecovery && patientRecoveryAllowed && (
        <PatientPasswordReset onClose={() => setShowRecovery(false)} />
      )}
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

export default LoginPage;
