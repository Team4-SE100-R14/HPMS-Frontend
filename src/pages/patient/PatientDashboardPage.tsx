import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import EncounterDetailModal from "@/components/patient/EncounterDetailModal";
import ParaclinicalResultDetailModal from "@/components/patient/ParaclinicalResultDetailModal";
import PatientProfileCard from "@/components/patient/PatientProfileCard";
import {
  SessionSecurityMenu,
  type SessionSecurityControls,
} from "@/components/layout/SessionSecurityMenu";
import Button from "@/components/ui/Button";
import {
  AlertCircle,
  Bed,
  ChevronLeft,
  ChevronRight,
  FileImage,
  FileText,
  FlaskConical,
  HeartPulse,
  LogOut,
  RefreshCw,
  ShieldCheck,
} from "@/components/ui/Icon";
import Tooltip from "@/components/ui/Tooltip";
import { useAuth } from "@/hooks/useAuth";
import { PATHS } from "@/router/paths";
import { getErrorMessage, isAbortError } from "@/services/apiError";
import {
  applyPortalTabFetchError,
  applyPortalTabFetchSuccess,
  applyPortalTabPageChange,
  applyPortalTabRefresh,
  createInitialPortalTabSlice,
  DEFAULT_PORTAL_PAGE_SIZE,
  formatParaclinicalServiceType,
  formatPortalDate,
  formatPortalStatus,
  getUnmaskableProfileAttributes,
  isSafePortalDownloadUrl,
  patientPortalService,
  type PortalPageResult,
  type PortalTabSlice,
} from "@/services/patientPortalService";
import type { PaginationMeta } from "@/types/common";
import type {
  OwnUnmaskResponse,
  PatientEncounterDetailResponse,
  PatientEncounterSummaryResponse,
  PatientInpatientSummaryResponse,
  PatientMedicationResponse,
  PatientParaclinicalResultDetailResponse,
  PatientParaclinicalResultSummaryResponse,
  PatientProfileResponse,
} from "@/types/patient";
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
    label: "Khám ngoại trú",
    shortLabel: "Khám ngoại trú",
  },
  {
    id: "inpatient",
    label: "Điều trị nội trú",
    shortLabel: "Điều trị nội trú",
  },
  {
    id: "medications",
    label: "Đơn thuốc đang dùng",
    shortLabel: "Đơn thuốc",
  },
  {
    id: "results",
    label: "Kết quả cận lâm sàng",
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

function PortalSectionShell({
  icon,
  title,
  subtitle,
  loading,
  error,
  onRefresh,
  meta,
  onPageChange,
  children,
}: {
  icon: ReactNode;
  title: string;
  subtitle?: string;
  loading: boolean;
  error: string;
  onRefresh: () => void;
  meta: PaginationMeta | null;
  onPageChange: (nextPage: number) => void;
  children: ReactNode;
}) {
  const currentPage = meta?.page ?? 0;
  const totalPages = meta?.totalPages ?? 0;
  const totalElements = meta?.totalElements ?? 0;

  return (
    <section className="rounded-xl border border-border-subtle bg-surface p-5 shadow-clinical-xs sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-border-subtle pb-4">
        <div className="flex items-start gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-brand-surface text-brand-deep">
            {icon}
          </div>
          <div>
            <h2 className="heading-page text-text-primary">{title}</h2>
            {subtitle && (
              <p className="body-clinical mt-0.5 text-text-muted">{subtitle}</p>
            )}
          </div>
        </div>
        <Button
          variant="secondary"
          size="sm"
          disabled={loading}
          onClick={onRefresh}
        >
          <RefreshCw
            aria-hidden="true"
            strokeWidth={1.75}
            className={`h-4 w-4 ${loading ? "animate-spin" : ""}`}
          />
          {loading ? "Đang tải..." : "Làm mới"}
        </Button>
      </div>

      {error && (
        <div
          role="alert"
          className="mt-4 flex flex-col gap-3 rounded-xl border border-critical/25 bg-critical-bg p-4 text-critical sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="flex items-start gap-2.5">
            <AlertCircle
              aria-hidden="true"
              strokeWidth={1.75}
              className="mt-0.5 h-5 w-5 shrink-0"
            />
            <p className="body-clinical">{error}</p>
          </div>
          <Button variant="secondary" size="sm" onClick={onRefresh}>
            Thử lại
          </Button>
        </div>
      )}

      <div className="mt-4">{children}</div>

      {meta && totalElements > 0 && (
        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-border-subtle pt-4">
          <p className="caption-meta text-text-muted">
            Tổng <strong className="text-text-primary">{totalElements}</strong>{" "}
            bản ghi · Trang{" "}
            <strong className="text-text-primary">{currentPage + 1}</strong> /{" "}
            <strong className="text-text-primary">
              {Math.max(1, totalPages)}
            </strong>
          </p>
          <div className="flex items-center gap-2">
            <Button
              variant="secondary"
              size="sm"
              disabled={!meta.hasPrevious || loading}
              onClick={() => onPageChange(Math.max(0, currentPage - 1))}
            >
              <ChevronLeft
                aria-hidden="true"
                strokeWidth={1.75}
                className="h-4 w-4"
              />
              Trước
            </Button>
            <Button
              variant="secondary"
              size="sm"
              disabled={!meta.hasNext || loading}
              onClick={() => onPageChange(currentPage + 1)}
            >
              Sau
              <ChevronRight
                aria-hidden="true"
                strokeWidth={1.75}
                className="h-4 w-4"
              />
            </Button>
          </div>
        </div>
      )}
    </section>
  );
}

function ListSkeleton() {
  return (
    <div className="space-y-3" aria-busy="true">
      {[0, 1, 2].map((item) => (
        <div
          key={item}
          className="h-20 animate-pulse rounded-xl bg-subsurface"
        />
      ))}
    </div>
  );
}

function EmptyMessage({ message }: { message: string }) {
  return (
    <div className="rounded-xl border border-dashed border-border-subtle bg-subsurface/40 px-5 py-8 text-center">
      <p className="body-patient text-text-muted">{message}</p>
    </div>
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

  const [profile, setProfile] = useState<PatientProfileResponse | null>(null);
  const [profileLoading, setProfileLoading] = useState(true);
  const [profileError, setProfileError] = useState("");
  const [profileNonce, setProfileNonce] = useState(0);

  const [revealedValues, setRevealedValues] = useState<
    OwnUnmaskResponse["values"] | null
  >(null);
  const [unmasking, setUnmasking] = useState(false);
  const [unmaskError, setUnmaskError] = useState("");

  const [outpatientState, setOutpatientState] = useState<
    PortalTabSlice<PatientEncounterSummaryResponse>
  >(() => createInitialPortalTabSlice());
  const [inpatientState, setInpatientState] = useState<
    PortalTabSlice<PatientInpatientSummaryResponse>
  >(() => createInitialPortalTabSlice());
  const [medicationsState, setMedicationsState] = useState<
    PortalTabSlice<PatientMedicationResponse>
  >(() => createInitialPortalTabSlice());
  const [resultsState, setResultsState] = useState<
    PortalTabSlice<PatientParaclinicalResultSummaryResponse>
  >(() => createInitialPortalTabSlice());

  const [selectedEncounterId, setSelectedEncounterId] = useState<string | null>(
    null,
  );
  const [encounterDetail, setEncounterDetail] =
    useState<PatientEncounterDetailResponse | null>(null);
  const [encounterDetailLoading, setEncounterDetailLoading] = useState(false);
  const [encounterDetailError, setEncounterDetailError] = useState("");
  const [encounterDetailNonce, setEncounterDetailNonce] = useState(0);

  const [selectedResultId, setSelectedResultId] = useState<string | null>(null);
  const [resultDetail, setResultDetail] =
    useState<PatientParaclinicalResultDetailResponse | null>(null);
  const [resultDetailLoading, setResultDetailLoading] = useState(false);
  const [resultDetailError, setResultDetailError] = useState("");
  const [resultDetailNonce, setResultDetailNonce] = useState(0);

  const [downloadingAttachmentId, setDownloadingAttachmentId] = useState<
    string | null
  >(null);
  const [downloadError, setDownloadError] = useState("");
  const [previewAttachment, setPreviewAttachment] = useState<{
    url: string;
    fileName: string;
    kind: "image" | "pdf";
  } | null>(null);

  const profileSeqRef = useRef(0);
  const unmaskAbortRef = useRef<AbortController | null>(null);
  const unmaskSeqRef = useRef(0);
  const downloadAbortRef = useRef<AbortController | null>(null);
  const downloadSeqRef = useRef(0);
  const tabSeqRef = useRef<Record<PortalTab, number>>({
    outpatient: 0,
    inpatient: 0,
    medications: 0,
    results: 0,
  });

  useEffect(() => {
    return () => {
      unmaskAbortRef.current?.abort();
      downloadAbortRef.current?.abort();
    };
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    const reqId = ++profileSeqRef.current;

    patientPortalService
      .getProfile({ signal: controller.signal })
      .then((data) => {
        if (reqId !== profileSeqRef.current) return;
        setProfile(data);
        setProfileError("");
        setProfileLoading(false);
      })
      .catch((error: unknown) => {
        if (isAbortError(error) || reqId !== profileSeqRef.current) return;
        setProfileError(
          getErrorMessage(error, "Không thể tải hồ sơ cá nhân lúc này."),
        );
        setProfileLoading(false);
      });

    return () => {
      controller.abort();
    };
  }, [profileNonce]);

  const loadTabSlice = useCallback(
    <T,>(
      tab: PortalTab,
      page: number,
      fetcher: (query: {
        page: number;
        size: number;
        signal: AbortSignal;
      }) => Promise<PortalPageResult<T>>,
      setSlice: React.Dispatch<React.SetStateAction<PortalTabSlice<T>>>,
      signal: AbortSignal,
    ) => {
      const reqId = ++tabSeqRef.current[tab];

      fetcher({ page, size: DEFAULT_PORTAL_PAGE_SIZE, signal })
        .then((res) => {
          if (reqId !== tabSeqRef.current[tab]) return;
          // Auto-clamp out-of-range page back to the last valid page when items expire (PT-02).
          if (
            res.items.length === 0 &&
            res.meta.totalElements > 0 &&
            page > 0
          ) {
            const clampedPage = Math.max(0, res.meta.totalPages - 1);
            if (clampedPage !== page) {
              setSlice((prev) => applyPortalTabPageChange(prev, clampedPage));
              return;
            }
          }
          setSlice((prev) => applyPortalTabFetchSuccess(prev, res));
        })
        .catch((error: unknown) => {
          if (reqId !== tabSeqRef.current[tab]) return;
          if (isAbortError(error)) {
            setSlice((prev) =>
              prev.loading ? { ...prev, loading: false } : prev,
            );
            return;
          }
          setSlice((prev) =>
            applyPortalTabFetchError(
              prev,
              getErrorMessage(error, "Không thể tải dữ liệu lúc này."),
            ),
          );
        });
    },
    [],
  );

  useEffect(() => {
    if (activeTab !== "outpatient") return;
    const controller = new AbortController();
    loadTabSlice(
      "outpatient",
      outpatientState.page,
      (q) => patientPortalService.listEncounters(q),
      setOutpatientState,
      controller.signal,
    );
    return () => controller.abort();
  }, [activeTab, outpatientState.page, outpatientState.nonce, loadTabSlice]);

  useEffect(() => {
    if (activeTab !== "inpatient") return;
    const controller = new AbortController();
    loadTabSlice(
      "inpatient",
      inpatientState.page,
      (q) => patientPortalService.listInpatientRecords(q),
      setInpatientState,
      controller.signal,
    );
    return () => controller.abort();
  }, [activeTab, inpatientState.page, inpatientState.nonce, loadTabSlice]);

  useEffect(() => {
    if (activeTab !== "medications") return;
    const controller = new AbortController();
    loadTabSlice(
      "medications",
      medicationsState.page,
      (q) => patientPortalService.listCurrentMedications(q),
      setMedicationsState,
      controller.signal,
    );
    return () => controller.abort();
  }, [activeTab, medicationsState.page, medicationsState.nonce, loadTabSlice]);

  useEffect(() => {
    if (activeTab !== "results") return;
    const controller = new AbortController();
    loadTabSlice(
      "results",
      resultsState.page,
      (q) => patientPortalService.listParaclinicalResults(q),
      setResultsState,
      controller.signal,
    );
    return () => controller.abort();
  }, [activeTab, resultsState.page, resultsState.nonce, loadTabSlice]);

  useEffect(() => {
    if (!selectedEncounterId) return;
    const controller = new AbortController();

    patientPortalService
      .getEncounterDetail(selectedEncounterId, { signal: controller.signal })
      .then((data) => {
        if (controller.signal.aborted) return;
        setEncounterDetail(data);
        setEncounterDetailError("");
        setEncounterDetailLoading(false);
      })
      .catch((error: unknown) => {
        if (isAbortError(error) || controller.signal.aborted) return;
        setEncounterDetailError(
          getErrorMessage(error, "Không thể tải chi tiết lượt khám."),
        );
        setEncounterDetailLoading(false);
      });

    return () => controller.abort();
  }, [selectedEncounterId, encounterDetailNonce]);

  useEffect(() => {
    if (!selectedResultId) return;
    const controller = new AbortController();

    patientPortalService
      .getParaclinicalResultDetail(selectedResultId, {
        signal: controller.signal,
      })
      .then((data) => {
        if (controller.signal.aborted) return;
        setResultDetail(data);
        setResultDetailError("");
        setResultDetailLoading(false);
      })
      .catch((error: unknown) => {
        if (isAbortError(error) || controller.signal.aborted) return;
        setResultDetailError(
          getErrorMessage(error, "Không thể tải chi tiết kết quả cận lâm sàng."),
        );
        setResultDetailLoading(false);
      });

    return () => controller.abort();
  }, [selectedResultId, resultDetailNonce]);

  const abortActiveDownload = () => {
    downloadSeqRef.current += 1;
    downloadAbortRef.current?.abort();
    downloadAbortRef.current = null;
    setDownloadingAttachmentId(null);
    setDownloadError("");
  };

  const abortActiveUnmask = () => {
    unmaskSeqRef.current += 1;
    unmaskAbortRef.current?.abort();
    unmaskAbortRef.current = null;
    setUnmasking(false);
  };

  const handleRetryProfile = () => {
    abortActiveUnmask();
    setProfileLoading(true);
    setProfileError("");
    setProfileNonce((n) => n + 1);
  };

  const handleOpenEncounter = (encounterId: string) => {
    abortActiveDownload();
    setSelectedEncounterId(encounterId);
    setEncounterDetail(null);
    setEncounterDetailError("");
    setEncounterDetailLoading(true);
  };

  const handleRetryEncounter = () => {
    setEncounterDetailError("");
    setEncounterDetailLoading(true);
    setEncounterDetailNonce((n) => n + 1);
  };

  const handleCloseEncounter = () => {
    abortActiveDownload();
    setSelectedEncounterId(null);
    setEncounterDetail(null);
    setEncounterDetailError("");
    setEncounterDetailLoading(false);
  };

  const handleOpenResult = (detailId: string) => {
    abortActiveDownload();
    setSelectedResultId(detailId);
    setResultDetail(null);
    setResultDetailError("");
    setResultDetailLoading(true);
  };

  const handleRetryResult = () => {
    setResultDetailError("");
    setResultDetailLoading(true);
    setResultDetailNonce((n) => n + 1);
  };

  const handleCloseResult = () => {
    abortActiveDownload();
    setSelectedResultId(null);
    setResultDetail(null);
    setResultDetailError("");
    setResultDetailLoading(false);
  };

  const handleRevealPii = async () => {
    if (unmasking || !profile) return;
    const attributes = getUnmaskableProfileAttributes(profile);
    if (attributes.length === 0) return;

    unmaskAbortRef.current?.abort();
    const controller = new AbortController();
    unmaskAbortRef.current = controller;
    const reqId = ++unmaskSeqRef.current;

    setUnmasking(true);
    setUnmaskError("");
    try {
      const response = await patientPortalService.unmaskOwnPii(attributes, {
        signal: controller.signal,
      });
      if (reqId !== unmaskSeqRef.current || controller.signal.aborted) return;
      setRevealedValues(response.values ?? {});
    } catch (error) {
      if (
        isAbortError(error) ||
        reqId !== unmaskSeqRef.current ||
        controller.signal.aborted
      ) {
        return;
      }
      setUnmaskError(
        getErrorMessage(
          error,
          "Không thể hiển thị thông tin nhạy cảm lúc này.",
        ),
      );
    } finally {
      if (reqId === unmaskSeqRef.current) {
        unmaskAbortRef.current = null;
        setUnmasking(false);
      }
    }
  };

  const handleHidePii = () => {
    abortActiveUnmask();
    setRevealedValues(null);
    setUnmaskError("");
  };

  const handleDownloadAttachment = async (
    detailId: string,
    attachmentId: string,
    fileName: string,
  ) => {
    if (downloadingAttachmentId) return;
    downloadAbortRef.current?.abort();
    const controller = new AbortController();
    downloadAbortRef.current = controller;
    const reqId = ++downloadSeqRef.current;

    setDownloadingAttachmentId(attachmentId);
    setDownloadError("");
    try {
      const response = await patientPortalService.getAttachmentDownloadUrl(
        detailId,
        attachmentId,
        { signal: controller.signal },
      );
      if (reqId !== downloadSeqRef.current || controller.signal.aborted) {
        return;
      }
      if (!isSafePortalDownloadUrl(response.url)) {
        setDownloadError(
          `Liên kết tải tệp "${fileName}" không hợp lệ hoặc không an toàn.`,
        );
        return;
      }
      const safeUrl = response.url.trim();
      const mime = (response.mimeType ?? "").toLowerCase();
      const lowerName = fileName.toLowerCase();
      const isInlineImage =
        mime.startsWith("image/") ||
        /\.(png|jpe?g|webp|gif)$/.test(lowerName);
      const isInlinePdf =
        mime === "application/pdf" || lowerName.endsWith(".pdf");
      if (isInlineImage || isInlinePdf) {
        setPreviewAttachment({
          url: safeUrl,
          fileName: response.fileName || fileName,
          kind: isInlinePdf ? "pdf" : "image",
        });
      } else if (typeof window !== "undefined") {
        window.open(safeUrl, "_blank", "noopener,noreferrer");
      }
    } catch (error) {
      if (
        isAbortError(error) ||
        reqId !== downloadSeqRef.current ||
        controller.signal.aborted
      ) {
        return;
      }
      setDownloadError(
        getErrorMessage(
          error,
          `Không thể tạo liên kết tải tệp "${fileName}".`,
        ),
      );
    } finally {
      if (reqId === downloadSeqRef.current) {
        downloadAbortRef.current = null;
        setDownloadingAttachmentId(null);
      }
    }
  };

  const handleTabChange = (tabId: PortalTab) => {
    if (tabId === activeTab) return;
    if (tabId === "outpatient") {
      setOutpatientState(applyPortalTabRefresh);
    } else if (tabId === "inpatient") {
      setInpatientState(applyPortalTabRefresh);
    } else if (tabId === "medications") {
      setMedicationsState(applyPortalTabRefresh);
    } else {
      setResultsState(applyPortalTabRefresh);
    }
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

  const patientName =
    profile?.fullName || effectiveUser?.name || "Bệnh nhân";
  const patientId =
    profile?.patientCode || effectiveUser?.id || "Chưa xác định";
  const headerInitials = getUserInitials(patientName);

  return (
    <div className="min-h-screen bg-canvas text-text-primary">
      <header className="sticky top-0 z-[var(--z-nav)] border-b border-border-subtle bg-surface/95 backdrop-blur">
        <div className="mx-auto flex min-h-16 max-w-7xl items-center gap-3 px-4 py-3 sm:px-6">
          <BrandMark />
          <div className="min-w-0 flex-1">
            <p className="heading-card text-text-primary sm:heading-section">
              Cổng bệnh nhân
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
                Chỉ xem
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
            Chỉ xem
          </span>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 sm:py-8">
        <PatientProfileCard
          profile={profile}
          fallbackName={patientName}
          fallbackId={patientId}
          loading={profileLoading}
          error={profileError}
          onRetry={handleRetryProfile}
          revealedValues={revealedValues}
          unmasking={unmasking}
          unmaskError={unmaskError}
          onRevealPii={handleRevealPii}
          onHidePii={handleHidePii}
        />

        <nav
          className="mt-6 overflow-x-auto rounded-xl border border-border-subtle bg-surface p-1.5 shadow-sm"
          aria-label="Nội dung hồ sơ sức khỏe"
        >
          <div className="flex min-w-max gap-1" role="tablist">
            {TABS.map((tab) => (
              <button
                key={tab.id}
                id={`tab-${tab.id}`}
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

        <div
          className="mt-5"
          id={`panel-${activeTab}`}
          role="tabpanel"
          aria-labelledby={`tab-${activeTab}`}
        >
          {activeTab === "outpatient" && (
            <PortalSectionShell
              title="Khám ngoại trú"
              loading={outpatientState.loading || !outpatientState.loaded}
              error={outpatientState.error}
              onRefresh={() => setOutpatientState(applyPortalTabRefresh)}
              meta={outpatientState.meta}
              onPageChange={(page) =>
                setOutpatientState((prev) =>
                  applyPortalTabPageChange(prev, page),
                )
              }
              icon={
                <FileText
                  aria-hidden="true"
                  strokeWidth={1.75}
                  className="h-6 w-6"
                />
              }
            >
              {(outpatientState.loading || !outpatientState.loaded) &&
              outpatientState.items.length === 0 ? (
                <ListSkeleton />
              ) : outpatientState.items.length === 0 ? (
                outpatientState.error ? null : (
                  <EmptyMessage message="Bạn chưa có lượt khám ngoại trú đã hoàn tất nào được ghi nhận." />
                )
              ) : (
                <div className="space-y-3">
                  {outpatientState.items.map((item) => (
                    <article
                      key={item.encounterId}
                      className="flex flex-col justify-between gap-4 rounded-xl border border-border-subtle bg-subsurface/30 p-4 sm:flex-row sm:items-center"
                    >
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="mono-data rounded bg-brand-surface px-2 py-0.5 text-xs font-bold text-brand-deep">
                            {item.encounterId}
                          </span>
                          <span className="caption-meta text-text-muted">
                            Ngày khám: {formatPortalDate(item.examDate)}
                          </span>
                          <span
                            className={`caption-meta rounded-full px-2.5 py-0.5 font-medium ${
                              item.status === "AUTO_LOCKED"
                                ? "bg-warning-bg text-warning"
                                : "bg-normal-bg text-normal"
                            }`}
                          >
                            {formatPortalStatus(item.status)}
                          </span>
                        </div>
                        <p className="body-patient font-semibold text-text-primary">
                          {item.diagnosis
                            ? `${item.diagnosis.icd10Code} — ${item.diagnosis.diseaseName}`
                            : "Chưa ghi nhận chẩn đoán ICD-10"}
                        </p>
                        <p className="caption-meta text-text-secondary">
                          Bác sĩ: {item.doctorName || "Chưa cập nhật"} · Khoa:{" "}
                          {item.departmentName || "Chưa cập nhật"}
                        </p>
                      </div>
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => handleOpenEncounter(item.encounterId)}
                      >
                        Xem chi tiết
                      </Button>
                    </article>
                  ))}
                </div>
              )}
            </PortalSectionShell>
          )}

          {activeTab === "inpatient" && (
            <PortalSectionShell
              title="Điều trị nội trú"
              loading={inpatientState.loading || !inpatientState.loaded}
              error={inpatientState.error}
              onRefresh={() => setInpatientState(applyPortalTabRefresh)}
              meta={inpatientState.meta}
              onPageChange={(page) =>
                setInpatientState((prev) =>
                  applyPortalTabPageChange(prev, page),
                )
              }
              icon={
                <Bed
                  aria-hidden="true"
                  strokeWidth={1.75}
                  className="h-6 w-6"
                />
              }
            >
              {(inpatientState.loading || !inpatientState.loaded) &&
              inpatientState.items.length === 0 ? (
                <ListSkeleton />
              ) : inpatientState.items.length === 0 ? (
                inpatientState.error ? null : (
                  <EmptyMessage message="Bạn chưa có hồ sơ điều trị nội trú đã xuất viện nào." />
                )
              ) : (
                <div className="space-y-3">
                  {inpatientState.items.map((item) => (
                    <article
                      key={item.inpatientId}
                      className="rounded-xl border border-border-subtle bg-subsurface/30 p-4"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="mono-data rounded bg-brand-surface px-2 py-0.5 text-xs font-bold text-brand-deep">
                            {item.inpatientId}
                          </span>
                          <span className="font-semibold text-text-primary">
                            {item.departmentName || "Khoa nội trú"}
                          </span>
                        </div>
                        <span className="caption-meta rounded-full bg-normal-bg px-2.5 py-0.5 font-medium text-normal">
                          {formatPortalStatus(item.status)}
                        </span>
                      </div>
                      <p className="caption-meta mt-2 text-text-muted">
                        Nhập viện: {formatPortalDate(item.admittedAt)} · Xuất
                        viện: {formatPortalDate(item.dischargedAt)}
                      </p>
                      <div className="mt-2.5 space-y-1">
                        {item.admissionDiagnosis && (
                          <p className="body-clinical text-text-secondary">
                            <strong className="text-text-primary">
                              Chẩn đoán nhập viện:
                            </strong>{" "}
                            {item.admissionDiagnosis}
                          </p>
                        )}
                        <p className="body-clinical text-text-secondary">
                          <strong className="text-text-primary">
                            Chẩn đoán ra viện:
                          </strong>{" "}
                          {item.diagnosis
                            ? `${item.diagnosis.icd10Code} — ${item.diagnosis.diseaseName}`
                            : "Chưa cập nhật"}
                        </p>
                        {item.dischargeConclusion && (
                          <p className="body-clinical text-text-secondary">
                            <strong className="text-text-primary">
                              Kết luận xuất viện:
                            </strong>{" "}
                            {item.dischargeConclusion}
                          </p>
                        )}
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </PortalSectionShell>
          )}

          {activeTab === "medications" && (
            <PortalSectionShell
              title="Đơn thuốc đang dùng"
              loading={medicationsState.loading || !medicationsState.loaded}
              error={medicationsState.error}
              onRefresh={() => setMedicationsState(applyPortalTabRefresh)}
              meta={medicationsState.meta}
              onPageChange={(page) =>
                setMedicationsState((prev) =>
                  applyPortalTabPageChange(prev, page),
                )
              }
              icon={
                <FlaskConical
                  aria-hidden="true"
                  strokeWidth={1.75}
                  className="h-6 w-6"
                />
              }
            >
              {(medicationsState.loading || !medicationsState.loaded) &&
              medicationsState.items.length === 0 ? (
                <ListSkeleton />
              ) : medicationsState.items.length === 0 ? (
                medicationsState.error ? null : (
                  <EmptyMessage message="Hiện không có thuốc nào đang trong đợt sử dụng." />
                )
              ) : (
                <div className="space-y-3">
                  {medicationsState.items.map((med, idx) => (
                    <article
                      key={`${med.prescriptionCode}-${med.medicationName}-${idx}`}
                      className="rounded-xl border border-border-subtle bg-subsurface/30 p-4"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="heading-card text-text-primary">
                              {med.medicationName}
                              {med.strength ? ` (${med.strength})` : ""}
                            </h3>
                            <span className="caption-meta rounded-full bg-normal-bg px-2.5 py-0.5 font-medium text-normal">
                              {formatPortalStatus(med.status)}
                            </span>
                          </div>
                          {med.activeIngredient && (
                            <p className="caption-meta mt-0.5 text-text-muted">
                              Hoạt chất: {med.activeIngredient}
                            </p>
                          )}
                        </div>
                        <span className="caption-meta rounded-full border border-info/20 bg-info-bg px-3 py-1 font-semibold text-info">
                          {med.daysLeft === 0
                            ? "Ngày cuối liệu trình"
                            : `Còn ${med.daysLeft} ngày`}
                        </span>
                      </div>

                      <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                        <p className="body-clinical text-text-secondary">
                          <strong className="text-text-primary">Cách dùng:</strong>{" "}
                          {med.usageFrequency || "Theo chỉ định"}
                          {med.administrationRoute
                            ? ` (${med.administrationRoute})`
                            : ""}
                        </p>
                        <p className="body-clinical text-text-secondary">
                          <strong className="text-text-primary">Số lượng:</strong>{" "}
                          {med.quantity ?? "—"} {med.unit || ""} ·{" "}
                          {med.durationDays ?? "—"} ngày
                        </p>
                        <p className="body-clinical text-text-secondary">
                          <strong className="text-text-primary">
                            Thời gian:
                          </strong>{" "}
                          {formatPortalDate(med.startDate)} →{" "}
                          {formatPortalDate(med.endDate)}
                        </p>
                      </div>

                      {med.dosageInstructions && (
                        <p className="body-clinical mt-2 rounded-lg bg-surface px-3 py-2 text-text-secondary">
                          Hướng dẫn: {med.dosageInstructions}
                        </p>
                      )}

                      {med.doctorInstructions && (
                        <p className="body-clinical mt-2 rounded-lg border border-info/20 bg-info-bg/50 px-3 py-2 text-text-secondary">
                          <strong className="text-text-primary">
                            Lời dặn bác sĩ:
                          </strong>{" "}
                          {med.doctorInstructions}
                        </p>
                      )}

                      <p className="caption-meta mt-2.5 text-text-muted">
                        Đơn:{" "}
                        <span className="mono-data font-semibold">
                          {med.prescriptionCode}
                        </span>{" "}
                        · Bác sĩ: {med.doctorName || "Chưa cập nhật"} · Lượt
                        khám:{" "}
                        <span className="mono-data">{med.encounterId}</span>
                      </p>
                    </article>
                  ))}
                </div>
              )}
            </PortalSectionShell>
          )}

          {activeTab === "results" && (
            <PortalSectionShell
              title="Kết quả cận lâm sàng"
              subtitle="Đã được bác sĩ xác nhận"
              loading={resultsState.loading || !resultsState.loaded}
              error={resultsState.error}
              onRefresh={() => setResultsState(applyPortalTabRefresh)}
              meta={resultsState.meta}
              onPageChange={(page) =>
                setResultsState((prev) => applyPortalTabPageChange(prev, page))
              }
              icon={
                <FileImage
                  aria-hidden="true"
                  strokeWidth={1.75}
                  className="h-6 w-6"
                />
              }
            >
              {(resultsState.loading || !resultsState.loaded) &&
              resultsState.items.length === 0 ? (
                <ListSkeleton />
              ) : resultsState.items.length === 0 ? (
                resultsState.error ? null : (
                  <EmptyMessage message="Chưa có kết quả cận lâm sàng nào được công bố." />
                )
              ) : (
                <div className="space-y-3">
                  {resultsState.items.map((item) => (
                    <article
                      key={item.detailId}
                      className="flex flex-col justify-between gap-4 rounded-xl border border-border-subtle bg-subsurface/30 p-4 sm:flex-row sm:items-center"
                    >
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-semibold text-text-primary">
                            {item.serviceName}
                          </span>
                          <span className="caption-meta rounded-full bg-brand-surface px-2.5 py-0.5 font-medium text-brand-deep">
                            {formatParaclinicalServiceType(item.serviceType)}
                          </span>
                          <span
                            className={`caption-meta rounded-full px-2.5 py-0.5 font-medium ${
                              item.status === "AUTO_LOCKED"
                                ? "bg-warning-bg text-warning"
                                : "bg-normal-bg text-normal"
                            }`}
                          >
                            {formatPortalStatus(item.status)}
                          </span>
                        </div>
                        <p className="caption-meta text-text-muted">
                          Hoàn tất: {formatPortalDate(item.completedAt)} · Phiếu{" "}
                          <span className="mono-data">{item.orderId}</span> · Tệp
                          đính kèm: {item.attachmentCount}
                        </p>
                      </div>
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => handleOpenResult(item.detailId)}
                      >
                        Xem kết quả
                      </Button>
                    </article>
                  ))}
                </div>
              )}
            </PortalSectionShell>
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

      {selectedEncounterId && (
        <EncounterDetailModal
          encounterId={selectedEncounterId}
          detail={encounterDetail}
          loading={encounterDetailLoading}
          error={encounterDetailError}
          downloadingAttachmentId={downloadingAttachmentId}
          downloadError={downloadError}
          onRetry={handleRetryEncounter}
          onClose={handleCloseEncounter}
          onDownloadAttachment={handleDownloadAttachment}
        />
      )}

      {selectedResultId && (
        <ParaclinicalResultDetailModal
          detailId={selectedResultId}
          detail={resultDetail}
          loading={resultDetailLoading}
          error={resultDetailError}
          downloadingAttachmentId={downloadingAttachmentId}
          downloadError={downloadError}
          onRetry={handleRetryResult}
          onClose={handleCloseResult}
          onDownloadAttachment={handleDownloadAttachment}
        />
      )}

      {previewAttachment && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Xem trước tệp ${previewAttachment.fileName}`}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4"
        >
          <div className="flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl bg-surface shadow-2xl">
            <div className="flex items-center justify-between gap-3 border-b border-border-subtle px-5 py-3.5">
              <h3 className="truncate font-heading text-sm font-bold text-text-primary">
                {previewAttachment.fileName}
              </h3>
              <div className="flex items-center gap-2">
                <a
                  href={previewAttachment.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="rounded-lg border border-border-subtle px-3 py-1.5 text-xs font-semibold text-brand-deep hover:bg-brand-surface"
                >
                  Mở tab mới / Tải về
                </a>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setPreviewAttachment(null)}
                >
                  Đóng
                </Button>
              </div>
            </div>
            <div className="flex flex-1 items-center justify-center overflow-auto bg-subsurface p-4">
              {previewAttachment.kind === "image" ? (
                <img
                  src={previewAttachment.url}
                  alt={previewAttachment.fileName}
                  className="max-h-[75vh] max-w-full rounded-lg object-contain"
                />
              ) : (
                <iframe
                  title={previewAttachment.fileName}
                  src={previewAttachment.url}
                  className="h-[75vh] w-full rounded-lg border border-border-subtle bg-white"
                />
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export { PatientDashboardPage };
