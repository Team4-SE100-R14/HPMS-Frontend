import { useState, type ReactNode } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import Tooltip from "@/components/ui/Tooltip";
import {
  Bed,
  FileImage,
  FileText,
  FlaskConical,
  HeartPulse,
  Info,
  LogOut,
  ShieldCheck,
} from "@/components/ui/Icon";
import {
  SessionSecurityMenu,
  type SessionSecurityControls,
} from "@/components/layout/SessionSecurityMenu";
import { useAuth } from "@/hooks/useAuth";
import { PATHS } from "@/router/paths";
import { getUserInitials } from "@/utils/session";

export interface PatientDashboardPageProps {
  user?: {
    id?: string;
    name?: string;
    role?: string;
  };
  onLogout?: () => void;
}

type PortalTab = "outpatient" | "inpatient" | "medications" | "results";

const VALID_TABS: readonly PortalTab[] = [
  "outpatient",
  "inpatient",
  "medications",
  "results",
] as const;

interface PortalTabDefinition {
  id: PortalTab;
  label: string;
  shortLabel: string;
}

const TABS: PortalTabDefinition[] = [
  {
    id: "outpatient",
    label: "Lịch sử khám ngoại trú",
    shortLabel: "Khám ngoại trú",
  },
  {
    id: "inpatient",
    label: "Hồ sơ điều trị nội trú",
    shortLabel: "Điều trị nội trú",
  },
  {
    id: "medications",
    label: "Đơn thuốc đang dùng",
    shortLabel: "Đơn thuốc",
  },
  {
    id: "results",
    label: "Kết quả Cận lâm sàng & Hình ảnh",
    shortLabel: "Kết quả y khoa",
  },
];

function BrandMark() {
  return (
    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-deep text-surface shadow-clinical-xs">
      <HeartPulse aria-hidden="true" strokeWidth={1.75} className="h-6 w-6" />
    </div>
  );
}

function EmptyTab({
  icon,
  title,
  description,
  children,
}: {
  icon: ReactNode;
  title: string;
  description: string;
  children?: ReactNode;
}) {
  return (
    <section className="rounded-xl border border-border-subtle bg-surface p-6 shadow-clinical-xs sm:p-8">
      <div className="mb-5 flex h-12 w-12 items-center justify-center rounded-xl bg-brand-surface text-brand-deep">
        {icon}
      </div>
      <h2 className="heading-page text-text-primary">{title}</h2>
      <p className="body-patient mt-2 max-w-2xl text-text-muted">
        {description}
      </p>
      {children}
    </section>
  );
}

export default function PatientDashboardPage({
  user,
  onLogout,
}: PatientDashboardPageProps) {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const tabParam = searchParams.get("tab") as PortalTab | null;
  const [localTab, setLocalTab] = useState<PortalTab>(
    tabParam && VALID_TABS.includes(tabParam) ? tabParam : "outpatient",
  );
  const activeTab: PortalTab =
    tabParam && VALID_TABS.includes(tabParam) ? tabParam : localTab;

  const { user: sessionUser, logout } = useAuth();
  const effectiveUser =
    user ?? (sessionUser?.role === "patient" ? sessionUser : undefined);

  const handleTabChange = (tabId: PortalTab) => {
    setLocalTab(tabId);
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        next.set("tab", tabId);
        return next;
      },
      { replace: true },
    );
  };

  const handleLogout = async () => {
    if (onLogout) {
      onLogout();
      return;
    }
    try {
      await logout();
      navigate(PATHS.AUTH.LOGIN, { replace: true });
    } catch {
      // AuthProvider displays the error toast when server logout confirmation fails.
    }
  };

  const sessionControls: SessionSecurityControls = {
    openAccountSecurity: () => {
      navigate(PATHS.ACCOUNT.SECURITY + "?from=patient", {
        state: { from: PATHS.PATIENT.PORTAL, role: "patient" },
      });
    },
  };

  const patientName = effectiveUser?.name || "Bệnh nhân";
  const patientId = effectiveUser?.id || "Chưa xác định";
  const headerInitials = getUserInitials(patientName);

  return (
    <div className="min-h-screen bg-canvas text-text-primary">
      <header className="sticky top-0 z-[var(--z-nav)] border-b border-border-subtle bg-surface/95 backdrop-blur">
        <div className="mx-auto flex min-h-16 max-w-7xl items-center gap-3 px-4 py-3 sm:px-6">
          <BrandMark />
          <div className="min-w-0 flex-1">
            <p className="heading-card text-text-primary sm:heading-section">
              HPMS - Cổng Thông Tin Bệnh Nhân
            </p>
            <p className="caption-meta hidden text-text-muted sm:block">
              Hồ sơ sức khỏe cá nhân an toàn và liên tục
            </p>
          </div>
          <SessionSecurityMenu
            user={
              effectiveUser ?? {
                id: patientId,
                name: patientName,
                role: "patient",
              }
            }
            controls={sessionControls}
          />
          <div className="hidden items-center gap-3 border-l border-border-subtle pl-3 sm:flex">
            <div className="heading-card flex h-9 w-9 items-center justify-center rounded-full bg-brand-surface font-bold text-brand-deep">
              {headerInitials}
            </div>
            <div>
              <p className="caption-meta font-semibold text-text-primary">
                Bệnh nhân: {patientName}
              </p>
              <span className="caption-meta mt-0.5 inline-flex rounded-full bg-normal-bg px-2 py-0.5 font-medium text-normal">
                Chỉ xem (Read-only)
              </span>
            </div>
          </div>
          <Tooltip content="Đăng xuất" position="bottom">
            <button
              type="button"
              onClick={handleLogout}
              aria-label="Đăng xuất"
              className="interactive-tactile cursor-pointer rounded-lg p-2.5 text-text-muted hover:bg-subsurface hover:text-text-primary"
            >
              <LogOut
                aria-hidden="true"
                strokeWidth={1.75}
                className="h-5 w-5"
              />
            </button>
          </Tooltip>
        </div>
        <div className="flex items-center justify-between border-t border-border-subtle px-4 py-2 sm:hidden">
          <span className="caption-meta font-semibold text-text-primary">
            Bệnh nhân: {patientName}
          </span>
          <span className="caption-meta rounded-full bg-normal-bg px-2 py-1 font-medium text-normal">
            Chỉ xem (Read-only)
          </span>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 sm:py-8">
        <section
          aria-labelledby="patient-summary-title"
          className="overflow-hidden rounded-xl border border-border-subtle bg-surface shadow-clinical-xs"
        >
          <div className="bg-brand-surface/60 px-5 py-5 sm:px-7 sm:py-6">
            <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
              <div>
                <p className="label-ui text-brand-deep">
                  HỒ SƠ SỨC KHỎE CÁ NHÂN
                </p>
                <h1
                  id="patient-summary-title"
                  className="display-kpi mt-1 text-text-primary"
                >
                  {patientName}
                </h1>
                <p className="mono-data mt-1 text-text-muted">{patientId}</p>
              </div>
              <div className="flex flex-col items-start gap-3 lg:items-end">
                <div className="caption-meta flex flex-wrap gap-2">
                  <span className="rounded-full border border-border-subtle bg-surface px-3 py-2 text-text-secondary">
                    Mã định danh tài khoản:{" "}
                    <strong className="mono-data text-text-primary">
                      {patientId}
                    </strong>
                  </span>
                  <span className="rounded-full border border-border-subtle bg-surface px-3 py-2 text-text-secondary">
                    Hồ sơ y tế:{" "}
                    <strong className="text-text-primary">
                      Chưa đồng bộ theo tài khoản
                    </strong>
                  </span>
                </div>
              </div>
            </div>
          </div>
          <div className="border-t border-border-subtle p-5 sm:p-6">
            <div className="flex items-start gap-3 rounded-xl border border-info/20 bg-info-bg p-4 text-info">
              <Info
                aria-hidden="true"
                strokeWidth={1.75}
                className="mt-0.5 h-5 w-5 shrink-0"
              />
              <div>
                <p className="label-ui font-bold">
                  CHƯA TẢI DỮ LIỆU HỒ SƠ Y TẾ THEO TÀI KHOẢN
                </p>
                <p className="body-clinical mt-1">
                  Thông tin hành chính, tiền sử dị ứng, bệnh lý mạn tính và lịch
                  sử khám chữa bệnh cho tài khoản{" "}
                  <span className="mono-data font-semibold">{patientId}</span>{" "}
                  chưa được đồng bộ từ hệ thống bệnh án. Dữ liệu mẫu được ẩn để
                  tránh nhầm lẫn với hồ sơ y khoa của bạn.
                </p>
              </div>
            </div>
          </div>
        </section>

        <nav
          className="mt-6 overflow-x-auto rounded-xl border border-border-subtle bg-surface p-1.5 shadow-sm"
          aria-label="Nội dung hồ sơ sức khỏe"
        >
          <div className="flex min-w-max gap-1" role="tablist">
            {TABS.map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={activeTab === tab.id}
                aria-controls={`panel-${tab.id}`}
                onClick={() => handleTabChange(tab.id)}
                className={`interactive-tactile label-ui min-h-12 cursor-pointer rounded-lg px-4 py-3 ${
                  activeTab === tab.id
                    ? "bg-brand-deep text-surface shadow-clinical-xs"
                    : "text-text-muted hover:bg-subsurface hover:text-text-primary"
                }`}
              >
                <span className="sm:hidden">{tab.shortLabel}</span>
                <span className="hidden sm:inline">{tab.label}</span>
              </button>
            ))}
          </div>
        </nav>

        <div className="mt-5" id={`panel-${activeTab}`} role="tabpanel">
          {activeTab === "outpatient" && (
            <EmptyTab
              title="Lịch sử khám ngoại trú"
              description="Chưa tải được dữ liệu khám ngoại trú theo tài khoản của bạn. Dữ liệu mẫu được ẩn để đảm bảo an toàn thông tin y khoa."
              icon={
                <FileText
                  aria-hidden="true"
                  strokeWidth={1.75}
                  className="h-6 w-6"
                />
              }
            />
          )}

          {activeTab === "inpatient" && (
            <EmptyTab
              title="Hồ sơ điều trị nội trú"
              description="Chưa tải được dữ liệu điều trị nội trú theo tài khoản của bạn. Dữ liệu mẫu được ẩn để đảm bảo an toàn thông tin y khoa."
              icon={
                <Bed
                  aria-hidden="true"
                  strokeWidth={1.75}
                  className="h-6 w-6"
                />
              }
            />
          )}

          {activeTab === "medications" && (
            <EmptyTab
              title="Đơn thuốc đang dùng"
              description="Chưa tải được danh sách đơn thuốc theo tài khoản của bạn. Dữ liệu mẫu được ẩn để tránh nhầm lẫn liều dùng thực tế."
              icon={
                <FlaskConical
                  aria-hidden="true"
                  strokeWidth={1.75}
                  className="h-6 w-6"
                />
              }
            />
          )}

          {activeTab === "results" && (
            <EmptyTab
              title="Kết quả Cận lâm sàng & Hình ảnh"
              description="Chưa tải được kết quả xét nghiệm và chẩn đoán hình ảnh theo tài khoản của bạn. Dữ liệu mẫu được ẩn cho đến khi đồng bộ hồ sơ thực tế."
              icon={
                <FileImage
                  aria-hidden="true"
                  strokeWidth={1.75}
                  className="h-6 w-6"
                />
              }
            />
          )}
        </div>

        <footer className="mt-6 flex items-start gap-3 rounded-xl border border-info/20 bg-info-bg p-5 text-info">
          <ShieldCheck
            aria-hidden="true"
            strokeWidth={1.75}
            className="mt-0.5 h-5 w-5 shrink-0"
          />
          <p className="body-clinical">
            Hồ sơ bệnh án điện tử tuân thủ Thông tư 46/2018/TT-BYT. Mọi thông
            tin chưa hoàn tất hoặc ghi chú nội bộ tạm thời không hiển thị trên
            cổng thông tin này để đảm bảo an toàn y khoa.
          </p>
        </footer>
      </main>
    </div>
  );
}

export { PatientDashboardPage };
