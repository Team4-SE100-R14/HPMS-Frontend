import { useEffect, useMemo, useState, type ReactNode } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { Button } from "@/components/ui/Button";
import { ModalShell } from "@/components/ui/Modal";
import Pagination from "@/components/ui/Pagination";
import Tooltip from "@/components/ui/Tooltip";
import {
  AlertCircle,
  AlertTriangle,
  Bed,
  Download,
  Eye,
  EyeOff,
  FileCheck,
  FileImage,
  FileText,
  FlaskConical,
  HeartPulse,
  LogOut,
  MessageSquareText,
  ShieldCheck,
  UserCheck,
  X,
} from "@/components/ui/Icon";
import {
  SessionSecurityMenu,
  type SessionSecurityControls,
} from "@/components/layout/SessionSecurityMenu";
import { useAuth } from "@/hooks/useAuth";
import { PATHS } from "@/router/paths";
import {
  getUserInitials,
  PATIENT_PII_STORAGE_KEY,
  readPatientPiiVisible,
  writePatientPiiVisible,
} from "@/utils/session";

export interface PatientDashboardPageProps {
  user?: {
    id?: string;
    name?: string;
    role?: string;
  };
  onLogout?: () => void;
}

type PortalTab = "outpatient" | "inpatient" | "medications" | "results";
type AttachmentId = "xray" | "ecg" | "cbc" | "biochem";

interface LabMetricRow {
  name: string;
  value: string;
  unit: string;
  reference: string;
}

interface AttachmentDetail {
  id: AttachmentId;
  title: string;
  type: string;
  date: string;
  source: string;
  conclusion: string;
  labRows?: readonly LabMetricRow[];
}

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
    label: "Lịch sử khám ngoại trú (3 lượt)",
    shortLabel: "Khám ngoại trú",
  },
  {
    id: "inpatient",
    label: "Hồ sơ điều trị nội trú (1 lượt)",
    shortLabel: "Điều trị nội trú",
  },
  {
    id: "medications",
    label: "Đơn thuốc đang dùng (1 đơn)",
    shortLabel: "Đơn thuốc",
  },
  {
    id: "results",
    label: "Kết quả Cận lâm sàng & Hình ảnh (4 kết quả)",
    shortLabel: "Kết quả y khoa",
  },
];

const ATTACHMENTS: readonly AttachmentDetail[] = [
  {
    id: "xray",
    title: "X-Quang Ngực Thẳng",
    type: "Tệp PDF / Ảnh",
    date: "28/09/2026",
    source: "Khoa Chẩn đoán hình ảnh",
    conclusion:
      "Bóng tim không to. Hai phế trường sáng, không thấy tổn thương nhu mô phổi khu trú. Không tràn dịch màng phổi.",
  },
  {
    id: "ecg",
    title: "Điện tâm đồ ECG thường quy",
    type: "Đã có kết quả",
    date: "28/09/2026",
    source: "Phòng khám Ngoại trú",
    conclusion:
      "Nhịp xoang đều, tần số 72 lần/phút. Trục tim bình thường. Chưa ghi nhận biến đổi thiếu máu cơ tim cấp.",
  },
  {
    id: "cbc",
    title: "Công thức máu toàn phần",
    type: "Xét nghiệm huyết học",
    date: "27/09/2026",
    source: "Khoa Xét nghiệm",
    conclusion:
      "Các dòng tế bào máu ngoại vi trong giới hạn tham chiếu bình thường. Chưa ghi nhận thiếu máu hay tăng bạch cầu.",
    labRows: [
      {
        name: "Hồng cầu (RBC)",
        value: "4.6",
        unit: "T/L",
        reference: "4.0 - 5.8",
      },
      {
        name: "Bạch cầu (WBC)",
        value: "7.8",
        unit: "G/L",
        reference: "4.0 - 10.0",
      },
      {
        name: "Huyết sắc tố (HGB)",
        value: "142",
        unit: "g/L",
        reference: "130 - 170",
      },
      {
        name: "Tiểu cầu (PLT)",
        value: "245",
        unit: "G/L",
        reference: "150 - 400",
      },
    ],
  },
  {
    id: "biochem",
    title: "Sinh hóa máu cơ bản",
    type: "Xét nghiệm sinh hóa",
    date: "27/09/2026",
    source: "Khoa Xét nghiệm sinh hóa",
    conclusion:
      "Đường huyết đói, chức năng thận và men gan trong ngưỡng bình thường. Tiếp tục duy trì chế độ ăn và thuốc theo đơn.",
    labRows: [
      {
        name: "Glucose (đói)",
        value: "5.4",
        unit: "mmol/L",
        reference: "3.9 - 6.1",
      },
      {
        name: "Creatinin",
        value: "82",
        unit: "µmol/L",
        reference: "62 - 106",
      },
      {
        name: "AST (GOT)",
        value: "24",
        unit: "U/L",
        reference: "< 37",
      },
      {
        name: "ALT (GPT)",
        value: "26",
        unit: "U/L",
        reference: "< 41",
      },
    ],
  },
];

const ENCOUNTER_ATTACHMENTS = ATTACHMENTS.filter(
  (item) => item.id === "xray" || item.id === "ecg",
);

const ATTACHMENT_BY_ID: Record<AttachmentId, AttachmentDetail> = {
  xray: ATTACHMENTS[0],
  ecg: ATTACHMENTS[1],
  cbc: ATTACHMENTS[2],
  biochem: ATTACHMENTS[3],
};

function BrandMark() {
  return (
    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-deep text-surface shadow-clinical-xs">
      <HeartPulse aria-hidden="true" strokeWidth={1.75} className="h-6 w-6" />
    </div>
  );
}

function Section({
  icon,
  title,
  children,
}: {
  icon: ReactNode;
  title: string;
  children: ReactNode;
}) {
  return (
    <section className="border-t border-border-subtle px-5 py-5 first:border-t-0 sm:px-6">
      <div className="flex items-start gap-3">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-brand-surface text-brand-deep">
          {icon}
        </div>
        <div className="min-w-0 flex-1">
          <h3 className="heading-card text-text-primary">{title}</h3>
          <div className="body-patient mt-2 text-text-secondary">
            {children}
          </div>
        </div>
      </div>
    </section>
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

function ResultPreview({
  attachment,
  onDownload,
  onClose,
}: {
  attachment: AttachmentDetail;
  onDownload: (attachment: AttachmentDetail) => void;
  onClose: () => void;
}) {
  return (
    <ModalShell
      titleId="result-preview-title"
      descriptionId="result-preview-description"
      onClose={onClose}
    >
      <div className="flex items-start justify-between gap-4 border-b border-border-subtle px-5 py-4 sm:px-6">
        <div>
          <p className="label-ui mb-1 text-brand-deep">KẾT QUẢ ĐÃ HOÀN TẤT</p>
          <h2
            id="result-preview-title"
            className="heading-section text-text-primary"
          >
            {attachment.title}
          </h2>
          <p
            id="result-preview-description"
            className="caption-meta mt-1 text-text-muted"
          >
            {attachment.date} · {attachment.source}
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Đóng bản xem kết quả"
          className="interactive-tactile cursor-pointer rounded-lg p-2 text-text-muted hover:bg-subsurface hover:text-text-primary"
        >
          <X aria-hidden="true" strokeWidth={1.75} className="h-5 w-5" />
        </button>
      </div>
      <div className="p-5 sm:p-6">
        {attachment.id === "xray" ? (
          <div className="rounded-xl bg-text-primary p-5 text-surface">
            <div className="mx-auto flex aspect-[4/3] max-w-md items-center justify-center rounded-lg border border-surface/20 bg-slate-800">
              <svg
                aria-label="Hình minh họa phim X-Quang ngực"
                role="img"
                viewBox="0 0 240 180"
                className="h-full w-full text-slate-300"
              >
                <path
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="3"
                  d="M120 20v140M95 28c-34 13-48 42-48 77 0 30 13 49 42 51 23 2 31-25 31-56V45c-8-11-15-16-25-17zm50 0c34 13 48 42 48 77 0 30-13 49-42 51-23 2-31-25-31-56V45c8-11 15-16 25-17zM77 48c21 8 32 18 43 34m43-34c-21 8-32 18-43 34M67 73c22 5 38 15 53 27m53-27c-22 5-38 15-53 27M62 99c23 4 40 10 58 24m58-24c-23 4-40 10-58 24"
                />
              </svg>
            </div>
            <p className="caption-meta mt-4 text-center text-slate-300">
              Bản xem trước hình ảnh chẩn đoán đã được giảm độ phân giải.
            </p>
          </div>
        ) : attachment.id === "ecg" ? (
          <div className="overflow-hidden rounded-xl border border-border-subtle bg-canvas p-4">
            <svg
              aria-label="Hình minh họa điện tâm đồ"
              role="img"
              viewBox="0 0 720 180"
              className="h-44 min-w-2xl text-critical"
            >
              <defs>
                <pattern
                  id="ecg-grid-small"
                  width="12"
                  height="12"
                  patternUnits="userSpaceOnUse"
                >
                  <path
                    d="M12 0H0V12"
                    fill="none"
                    stroke="currentColor"
                    strokeOpacity=".08"
                  />
                </pattern>
              </defs>
              <rect width="100%" height="100%" fill="url(#ecg-grid-small)" />
              <path
                fill="none"
                stroke="currentColor"
                strokeWidth="3"
                d="M0 95h70l12-20 14 52 15-105 17 128 15-55h76l12-20 14 52 15-105 17 128 15-55h76l12-20 14 52 15-105 17 128 15-55h76l12-20 14 52 15-105 17 128 15-55h76"
              />
            </svg>
          </div>
        ) : (
          <div className="overflow-hidden rounded-xl border border-border-subtle">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="caption-meta border-b border-border-strong bg-subsurface font-semibold uppercase text-text-secondary">
                  <tr>
                    <th className="px-4 py-3">Chỉ số xét nghiệm</th>
                    <th className="px-4 py-3">Kết quả</th>
                    <th className="px-4 py-3">Đơn vị</th>
                    <th className="px-4 py-3">Khoảng tham chiếu</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-subtle">
                  {attachment.labRows?.map((row) => (
                    <tr key={row.name} className="bg-surface">
                      <td className="px-4 py-3 font-semibold text-text-primary">
                        {row.name}
                      </td>
                      <td className="mono-data px-4 py-3 font-bold text-brand-deep">
                        {row.value}
                      </td>
                      <td className="mono-data px-4 py-3 text-text-secondary">
                        {row.unit}
                      </td>
                      <td className="mono-data px-4 py-3 text-text-muted">
                        {row.reference}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
        <div className="mt-5 rounded-xl border border-border-subtle bg-canvas p-4">
          <p className="label-ui text-text-muted">KẾT LUẬN CHUYÊN MÔN</p>
          <p className="body-clinical mt-2 text-text-secondary">
            {attachment.conclusion}
          </p>
        </div>
      </div>
      <div className="flex flex-wrap justify-end gap-2 border-t border-border-subtle bg-canvas px-5 py-4 sm:px-6">
        <Button variant="secondary" onClick={() => onDownload(attachment)}>
          <Download aria-hidden="true" strokeWidth={1.75} className="h-4 w-4" />
          Tải về bản text
        </Button>
        <Button onClick={onClose}>Đã hiểu</Button>
      </div>
    </ModalShell>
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

  const [preview, setPreview] = useState<AttachmentDetail | null>(null);
  const [resultsPage, setResultsPage] = useState(1);
  const [resultsPageSize, setResultsPageSize] = useState(2);
  const [notice, setNotice] = useState("");
  const [piiVisible, setPiiVisible] = useState<boolean>(readPatientPiiVisible);

  const { user: sessionUser, logout } = useAuth();
  const effectiveUser =
    user ?? (sessionUser?.role === "patient" ? sessionUser : undefined);

  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (event.key === PATIENT_PII_STORAGE_KEY || event.key === null) {
        setPiiVisible(readPatientPiiVisible());
      }
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  const handleTabChange = (tabId: PortalTab) => {
    setLocalTab(tabId);
    setNotice("");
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
    await logout();
    navigate(PATHS.AUTH.LOGIN, { replace: true });
  };

  const sessionControls: SessionSecurityControls = {
    openAccountSecurity: () => {
      navigate(PATHS.ACCOUNT.SECURITY + "?from=patient", {
        state: { from: PATHS.PATIENT.PORTAL, role: "patient" },
      });
    },
  };

  const PARACLINICAL_RESULTS = useMemo(
    () =>
      [
        {
          code: "CLS-26-01",
          attachmentId: "xray" as const,
          name: "X-Quang Ngực Thẳng",
          date: "28/09/2026",
          status: "Đã có kết quả",
          type: "Chẩn đoán hình ảnh",
        },
        {
          code: "CLS-26-02",
          attachmentId: "ecg" as const,
          name: "Điện tâm đồ ECG thường quy",
          date: "28/09/2026",
          status: "Đã có kết quả",
          type: "Thăm dò chức năng",
        },
        {
          code: "CLS-26-03",
          attachmentId: "cbc" as const,
          name: "Công thức máu toàn phần",
          date: "27/09/2026",
          status: "Đã có kết quả",
          type: "Xét nghiệm huyết học",
        },
        {
          code: "CLS-26-04",
          attachmentId: "biochem" as const,
          name: "Sinh hóa máu cơ bản",
          date: "27/09/2026",
          status: "Đã có kết quả",
          type: "Xét nghiệm sinh hóa",
        },
      ] as const,
    [],
  );

  const totalResultsPages = Math.max(
    1,
    Math.ceil(PARACLINICAL_RESULTS.length / resultsPageSize),
  );

  const paginatedResults = useMemo(() => {
    return PARACLINICAL_RESULTS.slice(
      (resultsPage - 1) * resultsPageSize,
      resultsPage * resultsPageSize,
    );
  }, [PARACLINICAL_RESULTS, resultsPage, resultsPageSize]);

  const togglePii = () => {
    setPiiVisible((visible) => {
      const next = !visible;
      writePatientPiiVisible(next);
      return next;
    });
  };

  const download = (attachment: AttachmentDetail) => {
    const labLines = attachment.labRows
      ? [
          "",
          "Bảng chỉ số:",
          ...attachment.labRows.map(
            (r) =>
              `- ${r.name}: ${r.value} ${r.unit} (Tham chiếu: ${r.reference})`,
          ),
        ]
      : [];

    const text = [
      "HPMS - KẾT QUẢ Y KHOA",
      `Tên kết quả: ${attachment.title}`,
      `Ngày thực hiện: ${attachment.date}`,
      `Đơn vị thực hiện: ${attachment.source}`,
      ...labLines,
      "",
      `Kết luận: ${attachment.conclusion}`,
      "",
      "Tài liệu minh họa trên cổng thông tin bệnh nhân HPMS.",
    ].join("\n");

    const url = URL.createObjectURL(
      new Blob(["\uFEFF", text], { type: "text/plain;charset=utf-8" }),
    );
    const link = document.createElement("a");
    link.href = url;
    link.download = `HPMS-${attachment.id}-${attachment.date.replace(/\//g, "-")}.txt`;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    setNotice(`Đã tạo tệp tải về cho “${attachment.title}”.`);
  };

  const patientName = effectiveUser?.name || "Nguyễn Văn An";
  const patientId = effectiveUser?.id || "BN-26-0001";
  const hsskCode = "HSSK-26-0001";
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
                    Mã định danh EMR:{" "}
                    <strong className="mono-data text-text-primary">
                      {patientId}
                    </strong>
                  </span>
                  <span className="rounded-full border border-border-subtle bg-surface px-3 py-2 text-text-secondary">
                    Mã HSSK:{" "}
                    <strong className="mono-data text-text-primary">
                      {hsskCode}
                    </strong>
                  </span>
                </div>
                <Tooltip
                  position="bottom"
                  content={
                    piiVisible
                      ? "Che số CCCD và Số điện thoại cá nhân để bảo vệ quyền riêng tư trên màn hình hiển thị"
                      : "Hiển thị đầy đủ số CCCD và Số điện thoại cá nhân trên thiết bị của bạn"
                  }
                >
                  <button
                    type="button"
                    onClick={togglePii}
                    aria-pressed={piiVisible}
                    className="label-ui interactive-tactile inline-flex cursor-pointer items-center gap-2 rounded-lg px-3 py-2 text-brand-deep hover:bg-surface"
                  >
                    {piiVisible ? (
                      <EyeOff
                        aria-hidden="true"
                        strokeWidth={1.75}
                        className="h-4 w-4"
                      />
                    ) : (
                      <Eye
                        aria-hidden="true"
                        strokeWidth={1.75}
                        className="h-4 w-4"
                      />
                    )}
                    {piiVisible
                      ? "Che thông tin nhạy cảm"
                      : "Bỏ che thông tin (Hiển thị đầy đủ)"}
                  </button>
                </Tooltip>
              </div>
            </div>
          </div>
          <div className="grid gap-px bg-border-subtle sm:grid-cols-2 lg:grid-cols-4">
            {[
              ["Ngày sinh", "15/08/1985"],
              ["Giới tính", "Nam"],
              ["Số CCCD", piiVisible ? "079123456789" : "079xxxxxx123"],
              ["SĐT", piiVisible ? "0901234567" : "090xxxx567"],
            ].map(([label, value]) => (
              <div key={label} className="bg-surface px-5 py-4 sm:px-7">
                <p className="caption-meta text-text-muted">{label}</p>
                <p
                  className={`mt-1 text-sm font-semibold text-text-primary ${
                    label === "Số CCCD" || label === "SĐT" ? "mono-data" : ""
                  }`}
                >
                  {value}
                </p>
              </div>
            ))}
          </div>
          <div className="grid gap-3 border-t border-border-subtle p-5 sm:p-6 lg:grid-cols-2">
            <Tooltip
              position="top"
              content="Cảnh báo an toàn: Tiền sử dị ứng thuốc cố định theo Hồ sơ sức khỏe. Bác sĩ sẽ bị chặn cứng nếu kê đơn thuốc chứa Penicillin."
              className="w-full"
            >
              <div className="interactive-peek flex w-full cursor-help items-start gap-3 rounded-xl border border-critical-border bg-critical-bg p-4 text-critical">
                <AlertTriangle
                  aria-hidden="true"
                  strokeWidth={1.75}
                  className="mt-0.5 h-5 w-5 shrink-0"
                />
                <div>
                  <p className="label-ui font-bold">TIỀN SỬ DỊ ỨNG</p>
                  <p className="body-clinical mt-1 font-semibold">
                    Penicillin (Sốc phản vệ), Aspirin (Phát ban nhẹ)
                  </p>
                </div>
              </div>
            </Tooltip>
            <Tooltip
              position="bottom"
              content="Phân loại bệnh lý mạn tính theo mã chuẩn quốc tế WHO ICD-10 (I10: Tăng huyết áp vô căn / nguyên phát)."
              className="w-full"
            >
              <div className="interactive-peek flex w-full cursor-help items-start gap-3 rounded-xl border border-warning/30 bg-warning-bg p-4 text-warning">
                <AlertCircle
                  aria-hidden="true"
                  strokeWidth={1.75}
                  className="mt-0.5 h-5 w-5 shrink-0"
                />
                <div>
                  <p className="label-ui font-bold">BỆNH LÝ MẠN TÍNH</p>
                  <p className="body-clinical mt-1 font-semibold">
                    Tăng huyết áp nguyên phát (I10)
                  </p>
                </div>
              </div>
            </Tooltip>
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

        {notice && (
          <p
            role="status"
            className="body-clinical mt-4 rounded-xl border border-normal/20 bg-normal-bg p-4 text-normal"
          >
            {notice}
          </p>
        )}

        <div className="mt-5" id={`panel-${activeTab}`} role="tabpanel">
          {activeTab === "outpatient" && (
            <article className="overflow-hidden rounded-xl border border-border-subtle bg-surface shadow-clinical-xs">
              <header className="flex flex-col gap-3 border-b border-border-subtle bg-canvas px-5 py-5 sm:flex-row sm:items-center sm:justify-between sm:px-6">
                <div>
                  <p className="label-ui text-brand-deep">
                    LƯỢT KHÁM NGOẠI TRÚ
                  </p>
                  <h2 className="heading-section mt-1 text-text-primary">
                    Lượt khám #PK-26-0128 - Ngày khám: 28/09/2026
                  </h2>
                </div>
                <span className="label-ui self-start rounded-full bg-normal px-3 py-1.5 font-bold text-surface sm:self-auto">
                  Đã hoàn tất
                </span>
              </header>
              <Section
                title="Bác sĩ phụ trách"
                icon={
                  <UserCheck
                    aria-hidden="true"
                    strokeWidth={1.75}
                    className="h-5 w-5"
                  />
                }
              >
                <p className="font-semibold text-text-primary">
                  BS. CKI Phan Huỳnh Hùng - Phòng khám Ngoại trú
                </p>
              </Section>
              <Section
                title="Chẩn đoán bệnh (ICD-10)"
                icon={
                  <FileText
                    aria-hidden="true"
                    strokeWidth={1.75}
                    className="h-5 w-5"
                  />
                }
              >
                <p>
                  <strong className="mono-data text-brand-deep">I10</strong> -
                  Bệnh tăng huyết áp vô căn (nguyên phát)
                </p>
              </Section>
              <Section
                title="Kết luận & Lời dặn của Bác sĩ"
                icon={
                  <MessageSquareText
                    aria-hidden="true"
                    strokeWidth={1.75}
                    className="h-5 w-5"
                  />
                }
              >
                <p>
                  Bệnh nhân tuân thủ phác đồ thuốc, hạn chế ăn mặn, tái khám sau
                  30 ngày.
                </p>
              </Section>
              <Section
                title="Đơn thuốc đã cấp (Đã khóa)"
                icon={
                  <FlaskConical
                    aria-hidden="true"
                    strokeWidth={1.75}
                    className="h-5 w-5"
                  />
                }
              >
                <div className="overflow-x-auto rounded-xl border border-border-subtle">
                  <table className="w-full min-w-2xl text-left text-sm">
                    <thead className="border-b border-border-subtle bg-canvas">
                      <tr>
                        {[
                          "Tên thuốc & Hàm lượng",
                          "Số lượng",
                          "Liều dùng / Ngày",
                          "Cách dùng",
                        ].map((column) => (
                          <th
                            key={column}
                            className="caption-meta whitespace-nowrap px-4 py-3 font-semibold text-text-muted"
                          >
                            {column}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      <tr>
                        <td className="px-4 py-4 font-semibold text-text-primary">
                          Amlodipine 5mg
                        </td>
                        <td className="whitespace-nowrap px-4 py-4">30 Viên</td>
                        <td className="whitespace-nowrap px-4 py-4">
                          1 viên/ngày
                        </td>
                        <td className="min-w-60 px-4 py-4">
                          Uống vào buổi sáng sau ăn
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </Section>
              <Section
                title="Kết quả cận lâm sàng đính kèm"
                icon={
                  <FileCheck
                    aria-hidden="true"
                    strokeWidth={1.75}
                    className="h-5 w-5"
                  />
                }
              >
                <div className="grid gap-3 lg:grid-cols-2">
                  {ENCOUNTER_ATTACHMENTS.map((attachment) => (
                    <div
                      key={attachment.id}
                      className="rounded-xl border border-border-subtle bg-canvas p-4"
                    >
                      <div className="flex items-start gap-3">
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-surface text-brand-deep">
                          <FileImage
                            aria-hidden="true"
                            strokeWidth={1.75}
                            className="h-5 w-5"
                          />
                        </div>
                        <div className="min-w-0">
                          <p className="font-semibold text-text-primary">
                            {attachment.title}
                          </p>
                          <p className="caption-meta mt-1 text-text-muted">
                            {attachment.type} · {attachment.date}
                          </p>
                        </div>
                      </div>
                      <div className="mt-4 flex flex-col gap-2 sm:flex-row">
                        <Button
                          onClick={() => setPreview(attachment)}
                          className="flex-1"
                        >
                          Xem kết quả
                        </Button>
                        <Button
                          variant="ghost"
                          onClick={() => download(attachment)}
                          className="flex-1 border border-border-subtle"
                        >
                          <Download
                            aria-hidden="true"
                            strokeWidth={1.75}
                            className="h-4 w-4"
                          />
                          Tải về
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              </Section>
            </article>
          )}

          {activeTab === "inpatient" && (
            <EmptyTab
              title="Hồ sơ điều trị nội trú"
              description="Một đợt điều trị nội trú đã hoàn tất và được đưa vào hồ sơ sức khỏe dọc của bạn."
              icon={
                <Bed
                  aria-hidden="true"
                  strokeWidth={1.75}
                  className="h-6 w-6"
                />
              }
            >
              <div className="mt-6 rounded-xl border border-border-subtle bg-canvas p-5">
                <p className="label-ui text-brand-deep">
                  ĐỢT ĐIỀU TRỊ #NT-26-0041
                </p>
                <p className="mt-2 font-semibold text-text-primary">
                  Khoa Nội trú · 12/08/2026 - 18/08/2026
                </p>
                <p className="body-clinical mt-2 text-text-muted">
                  Chẩn đoán ra viện: Viêm phổi cộng đồng. Tình trạng ra viện: Ổn
                  định.
                </p>
              </div>
            </EmptyTab>
          )}

          {activeTab === "medications" && (
            <EmptyTab
              title="Đơn thuốc đang dùng"
              description="Thông tin dưới đây giúp bạn theo dõi thuốc đang sử dụng. Không tự ý thay đổi liều nếu chưa hỏi bác sĩ."
              icon={
                <FlaskConical
                  aria-hidden="true"
                  strokeWidth={1.75}
                  className="h-6 w-6"
                />
              }
            >
              <div className="mt-6 flex flex-col gap-4 rounded-xl border border-border-subtle bg-canvas p-5 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className="font-semibold text-text-primary">
                    Amlodipine 5mg
                  </p>
                  <p className="body-clinical mt-1 text-text-muted">
                    1 viên/ngày · Uống vào buổi sáng sau ăn
                  </p>
                </div>
                <span className="label-ui self-start rounded-full bg-normal-bg px-3 py-1.5 text-normal sm:self-auto">
                  Đang sử dụng
                </span>
              </div>
            </EmptyTab>
          )}

          {activeTab === "results" && (
            <EmptyTab
              title="Kết quả Cận lâm sàng & Hình ảnh"
              description="Bốn kết quả đã được bác sĩ xác nhận và công bố trên cổng thông tin của bạn."
              icon={
                <FileImage
                  aria-hidden="true"
                  strokeWidth={1.75}
                  className="h-6 w-6"
                />
              }
            >
              <div className="mt-6 overflow-hidden rounded-xl border border-border-subtle bg-surface shadow-clinical-xs">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="caption-meta border-b border-border-strong bg-subsurface font-semibold uppercase text-text-secondary">
                      <tr>
                        {[
                          "Mã CLS",
                          "Tên xét nghiệm / CLS",
                          "Phân loại",
                          "Ngày thực hiện",
                          "Trạng thái",
                          "Thao tác",
                        ].map((h) => (
                          <th key={h} className="px-4 py-3 font-semibold">
                            {h}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border-subtle">
                      {paginatedResults.map((result) => (
                        <tr
                          key={result.code}
                          className="transition-colors hover:bg-canvas"
                        >
                          <td className="mono-data px-4 py-3 font-semibold text-brand-deep">
                            {result.code}
                          </td>
                          <td className="px-4 py-3 font-semibold text-text-primary">
                            {result.name}
                          </td>
                          <td className="caption-meta px-4 py-3 text-text-muted">
                            {result.type}
                          </td>
                          <td className="mono-data px-4 py-3 text-text-secondary">
                            {result.date}
                          </td>
                          <td className="px-4 py-3">
                            <span className="caption-meta inline-flex rounded-full bg-normal-bg px-2.5 py-0.5 font-semibold text-normal">
                              {result.status}
                            </span>
                          </td>
                          <td className="px-4 py-3">
                            <Button
                              variant="ghost"
                              size="sm"
                              className="border border-border-subtle text-brand-deep hover:bg-brand-surface"
                              onClick={() =>
                                setPreview(
                                  ATTACHMENT_BY_ID[result.attachmentId],
                                )
                              }
                            >
                              Xem chi tiết
                            </Button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <Pagination
                  currentPage={resultsPage}
                  totalPages={totalResultsPages}
                  totalItems={PARACLINICAL_RESULTS.length}
                  pageSize={resultsPageSize}
                  onPageChange={setResultsPage}
                  onPageSizeChange={setResultsPageSize}
                  pageSizeOptions={[2, 4, 8]}
                  itemLabel="kết quả"
                />
              </div>
            </EmptyTab>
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
      {preview && (
        <ResultPreview
          attachment={preview}
          onDownload={download}
          onClose={() => setPreview(null)}
        />
      )}
    </div>
  );
}

export { PatientDashboardPage };
