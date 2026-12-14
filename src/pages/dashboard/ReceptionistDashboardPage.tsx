import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import { useNavigate } from "react-router-dom";
import EmergencyArrivalBanner from "@/components/intake/EmergencyArrivalBanner";
import TopNav from "@/components/layout/TopNav";
import Button from "@/components/ui/Button";
import {
  AlertTriangle,
  Building2,
  Calendar,
  Check,
  CheckCircle2,
  ClipboardList,
  Eye,
  EyeOff,
  Info,
  Phone,
  RefreshCw,
  Search,
  Shield,
  ShieldAlert,
  Siren,
  User,
  UserPlus,
  X,
} from "@/components/ui/Icon";
import Modal from "@/components/ui/Modal";
import Pagination from "@/components/ui/Pagination";
import { TextArea } from "@/components/ui/TextArea";
import { TextInput } from "@/components/ui/TextInput";
import Tooltip from "@/components/ui/Tooltip";
import { useAuth } from "@/hooks/useAuth";
import useIntakeQueue from "@/hooks/useIntakeQueue";
import { ApiError, getDetailedErrorMessage } from "@/services/apiError";
import {
  DEPARTMENT_EMERGENCY_CODE,
  DEPARTMENT_OUTPATIENT_CODE,
  encounterService,
  formatDepartmentLabel,
  formatWaitSince,
  isEmergencyQueueItem,
  validateCreateEncounterInput,
} from "@/services/encounterService";
import {
  formatPatientGender,
  patientIntakeService,
  validatePatientRegistration,
  validatePatientSearch,
  type PatientRegistrationFormInput,
  type PatientSearchMode,
} from "@/services/patientIntakeService";
import type { SseConnectionState } from "@/services/sseClient";
import type { AuthUser } from "@/types/account";
import type { Gender } from "@/types/auth";
import type { AcuityCategory, QueueItemResponse } from "@/types/consultation";
import type {
  PatientDetailResponse,
  PatientSummaryResponse,
  PiiAttribute,
  UnmaskResponse,
} from "@/types/patient";
import { getLoginPathForRole } from "@/utils/session";

type QueueFilter = "all" | "EMERGENCY" | "NON_EMERGENCY";
type WorkspaceMode = "intake" | "register";

export interface ReceptionistDashboardPageProps {
  user?: AuthUser;
  onLogout?: () => void;
}

const SEARCH_MODES: readonly {
  id: PatientSearchMode;
  label: string;
  hint: string;
}[] = [
  {
    id: "cccd",
    label: "CCCD",
    hint: "Tra cứu chính xác 12 chữ số CCCD (gửi qua POST body)",
  },
  {
    id: "phone",
    label: "Số điện thoại",
    hint: "Tra cứu chính xác 10 chữ số SĐT bắt đầu bằng 0",
  },
  {
    id: "name_dob",
    label: "Họ tên & Ngày sinh",
    hint: "Tra cứu kết hợp họ tên (hỗ trợ không dấu) và ngày sinh",
  },
];

const QUICK_COMPLAINTS = [
  "Sốt cao",
  "Đau ngực, khó thở",
  "Đau bụng cấp",
  "Chấn thương / Ngã",
  "Tái khám định kỳ",
  "Chóng mặt, đau đầu",
] as const;

const INPUT_CLASS =
  "w-full rounded-lg border border-border-strong bg-surface px-3.5 py-2.5 text-sm text-text-primary transition-[border-color,box-shadow] focus:border-brand-primary focus:outline-none focus:ring-3 focus:ring-brand-primary/20";

const EMPTY_REGISTRATION_FORM: PatientRegistrationFormInput = {
  fullName: "",
  dateOfBirth: "",
  gender: "MALE",
  phoneNumber: "",
  emergencyContactName: "",
  emergencyContactPhone: "",
  citizenId: "",
  healthInsuranceNumber: "",
  address: "",
};

const SSE_INDICATOR_MAP: Readonly<
  Record<
    SseConnectionState,
    { label: string; badgeClass: string; dotClass: string; ping: boolean }
  >
> = {
  open: {
    label: "Trực tiếp (SSE)",
    badgeClass: "border-normal/20 bg-normal-bg text-normal",
    dotClass: "bg-normal",
    ping: true,
  },
  connecting: {
    label: "Đang kết nối SSE…",
    badgeClass: "border-info/20 bg-info-bg text-info",
    dotClass: "bg-info",
    ping: true,
  },
  reconnecting: {
    label: "Đang kết nối lại…",
    badgeClass: "border-warning/30 bg-warning-bg text-warning",
    dotClass: "bg-warning",
    ping: true,
  },
  closed: {
    label: "Mất kết nối / Chờ phiên",
    badgeClass: "border-critical-border bg-critical-bg text-critical",
    dotClass: "bg-critical",
    ping: false,
  },
};

function calculateAge(birthDate: string): number {
  const trimmed = birthDate.trim();
  if (!trimmed) return 0;
  const isoMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  let year: number;
  let month: number;
  let day: number;
  if (isoMatch) {
    year = Number(isoMatch[1]);
    month = Number(isoMatch[2]);
    day = Number(isoMatch[3]);
  } else {
    const parsed = new Date(trimmed);
    if (Number.isNaN(parsed.getTime())) return 0;
    year = parsed.getFullYear();
    month = parsed.getMonth() + 1;
    day = parsed.getDate();
  }
  const now = new Date();
  let age = now.getFullYear() - year;
  const currentMonth = now.getMonth() + 1;
  if (
    currentMonth < month ||
    (currentMonth === month && now.getDate() < day)
  ) {
    age -= 1;
  }
  return Math.max(0, age);
}

function getLocalTodayIso(): string {
  const now = new Date();
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, "0");
  const dd = String(now.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

function Field({
  label,
  htmlFor,
  required,
  error,
  helper,
  children,
}: {
  label: string;
  htmlFor?: string;
  required?: boolean;
  error?: string;
  helper?: string;
  children: ReactNode;
}) {
  return (
    <div>
      <label
        htmlFor={htmlFor}
        className="mb-1.5 block text-xs font-semibold text-text-secondary"
      >
        {label}
        {required && (
          <span className="ml-1 text-critical" aria-hidden="true">
            *
          </span>
        )}
      </label>
      {children}
      {error && (
        <p className="mt-1.5 text-xs font-medium text-critical">{error}</p>
      )}
      {!error && helper && (
        <p className="mt-1 text-xs text-text-muted">{helper}</p>
      )}
    </div>
  );
}

function MaskedValueBadge({
  id,
  label,
  masked,
  onUnmask,
  onError,
  icon,
}: {
  id: string;
  label: string;
  masked: string | null;
  onUnmask: () => Promise<UnmaskResponse>;
  onError: (message: string) => void;
  icon: ReactNode;
}) {
  const [revealed, setRevealed] = useState<{
    value: string;
    expiresAt: number;
  } | null>(null);
  const [seconds, setSeconds] = useState(0);
  const [loading, setLoading] = useState(false);

  const isMountedRef = useRef(true);
  const requestSeqRef = useRef(0);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    if (!revealed) return;
    const deadline = revealed.expiresAt;
    const interval = globalThis.setInterval(() => {
      const remaining = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
      if (remaining <= 0) {
        setRevealed(null);
        setSeconds(0);
      } else {
        setSeconds(remaining);
      }
    }, 500);
    return () => globalThis.clearInterval(interval);
  }, [revealed]);

  const handleToggle = async () => {
    if (revealed) {
      requestSeqRef.current += 1;
      setRevealed(null);
      setSeconds(0);
      return;
    }
    if (!masked || loading) return;

    const seq = ++requestSeqRef.current;
    onError("");
    setLoading(true);
    try {
      const response = await onUnmask();
      if (!isMountedRef.current || requestSeqRef.current !== seq) return;
      const ttl = response.displaySeconds > 0 ? response.displaySeconds : 30;
      setRevealed({
        value: response.value,
        expiresAt: Date.now() + ttl * 1000,
      });
      setSeconds(ttl);
    } catch (err) {
      if (!isMountedRef.current || requestSeqRef.current !== seq) return;
      onError(getDetailedErrorMessage(err));
    } finally {
      if (isMountedRef.current && requestSeqRef.current === seq) {
        setLoading(false);
      }
    }
  };

  const isRevealed = Boolean(revealed);

  return (
    <div
      id={id}
      className="flex items-center justify-between rounded-xl border border-border-subtle bg-surface p-2.5 shadow-clinical-xs transition-all hover:border-brand-primary/40"
    >
      <div className="flex min-w-0 items-center gap-2.5 pr-2">
        <span className="shrink-0 text-text-muted">{icon}</span>
        <div className="min-w-0">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-text-muted">
            {label}
          </p>
          <p className="truncate font-mono text-xs font-bold text-text-primary">
            {revealed?.value ?? (masked || "Chưa cập nhật")}
          </p>
        </div>
      </div>
      {masked && (
        <button
          type="button"
          disabled={loading}
          onClick={() => void handleToggle()}
          aria-label={
            isRevealed
              ? `Ẩn ${label.toLowerCase()}`
              : `Hiện đầy đủ ${label.toLowerCase()} trong 30s`
          }
          aria-pressed={isRevealed}
          className={`interactive-tactile flex cursor-pointer items-center gap-1.5 rounded-lg px-2.5 py-1 font-mono text-xs font-semibold tabular-nums transition-colors disabled:cursor-not-allowed disabled:opacity-60 ${
            isRevealed
              ? "border border-warning/40 bg-warning-bg text-warning hover:bg-warning-bg/80"
              : "border border-brand-primary/20 bg-brand-surface text-brand-deep hover:bg-brand-surface/80"
          }`}
        >
          {isRevealed ? (
            <>
              <EyeOff aria-hidden="true" className="h-3.5 w-3.5" />
              <span>{seconds}s</span>
            </>
          ) : (
            <>
              <Eye aria-hidden="true" className="h-3.5 w-3.5" />
              <span className="font-sans text-[11px]">
                {loading ? "Đang mở…" : "Hiện 30s"}
              </span>
            </>
          )}
        </button>
      )}
    </div>
  );
}

export default function ReceptionistDashboardPage({
  user,
  onLogout,
}: ReceptionistDashboardPageProps) {
  const navigate = useNavigate();
  const { user: sessionUser, logout } = useAuth();
  const effectiveUser: AuthUser = user ??
    sessionUser ?? {
      id: "",
      name: "Nhân viên tiếp đón",
      role: "receptionist",
      department: "Bàn Tiếp đón Trung tâm",
    };

  const handleLogout =
    onLogout ??
    (async () => {
      try {
        await logout();
        navigate(getLoginPathForRole(effectiveUser.role), { replace: true });
      } catch {
        // AuthProvider displays the logout error state if server confirmation fails.
      }
    });

  // 1. Mode & Active Patient State (loaded from BE PatientDetailResponse)
  const [mode, setMode] = useState<WorkspaceMode>("intake");
  const [activePatient, setActivePatient] =
    useState<PatientDetailResponse | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [unmaskError, setUnmaskError] = useState("");
  const patientLoadSeqRef = useRef(0);

  // 2. Intake Form State (CreateEncounterRequest)
  const [intakeComplaint, setIntakeComplaint] = useState("");
  const [intakeAcuity, setIntakeAcuity] = useState<AcuityCategory | "">("");
  const [intakeErrors, setIntakeErrors] = useState<Record<string, string>>({});
  const [intakeSubmitError, setIntakeSubmitError] = useState("");
  const [submittingIntake, setSubmittingIntake] = useState(false);

  // 3. New Patient Registration Form State (RegisterPatientRequest)
  const [newPatient, setNewPatient] = useState<PatientRegistrationFormInput>(
    EMPTY_REGISTRATION_FORM,
  );
  const [registerErrors, setRegisterErrors] = useState<Record<string, string>>(
    {},
  );
  const [registerApiError, setRegisterApiError] = useState("");
  const [submittingRegister, setSubmittingRegister] = useState(false);

  // 4. Search State (POST /v1/patients/search)
  const [searchMode, setSearchMode] = useState<PatientSearchMode>("cccd");
  const [searchCccd, setSearchCccd] = useState("");
  const [searchPhone, setSearchPhone] = useState("");
  const [searchName, setSearchName] = useState("");
  const [searchDob, setSearchDob] = useState("");
  const [searchError, setSearchError] = useState("");
  const [searching, setSearching] = useState(false);
  const [searchResults, setSearchResults] = useState<
    PatientSummaryResponse[] | null
  >(null);
  const [lastSearchSummary, setLastSearchSummary] = useState("");

  // 5. Real-time Waiting Queue & SSE State
  const {
    items: queue,
    totalElements: queueTotalElements,
    hasMore: queueHasMore,
    loading: queueLoading,
    loadingMore: queueLoadingMore,
    refreshing: queueRefreshing,
    error: queueError,
    connectionState,
    recentCall,
    recentEmergencyArrivals,
    refresh: refreshQueue,
    loadMore: loadMoreQueue,
    dismissEmergencyArrival,
    clearRecentCall,
  } = useIntakeQueue();

  const [queueFilter, setQueueFilter] = useState<QueueFilter>("all");
  const [queueSearch, setQueueSearch] = useState("");
  const [selectedEncounter, setSelectedEncounter] =
    useState<QueueItemResponse | null>(null);
  const [notice, setNotice] = useState("");
  const [warningNotice, setWarningNotice] = useState("");
  const [success, setSuccess] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(5);

  const todayIso = useMemo(() => getLocalTodayIso(), []);

  const clearActivePatientContext = () => {
    patientLoadSeqRef.current += 1;
    setActivePatient(null);
    setLoadingDetail(false);
    setUnmaskError("");
    setIntakeComplaint("");
    setIntakeAcuity("");
    setIntakeErrors({});
    setIntakeSubmitError("");
  };

  const resetSearch = () => {
    setSearchCccd("");
    setSearchPhone("");
    setSearchName("");
    setSearchDob("");
    setSearchError("");
    setSearchResults(null);
    setLastSearchSummary("");
  };

  const loadPatientDetailIntoIntake = async (
    patientId: string,
    customNotice?: string,
  ) => {
    const seq = ++patientLoadSeqRef.current;
    setActivePatient(null);
    setLoadingDetail(true);
    setSearchError("");
    setUnmaskError("");
    setIntakeErrors({});
    setIntakeSubmitError("");

    try {
      const detail = await patientIntakeService.getPatientDetail(patientId);
      if (patientLoadSeqRef.current !== seq) return;
      setActivePatient(detail);
      setIntakeComplaint("");
      setIntakeAcuity("");
      setMode("intake");
      setSearchResults(null);
      setNotice(
        customNotice ??
          `Đã tải hồ sơ bệnh nhân ${detail.fullName} (${detail.patientId}) để tiếp nhận khám.`,
      );
    } catch (err) {
      if (patientLoadSeqRef.current !== seq) return;
      setSearchError(getDetailedErrorMessage(err));
    } finally {
      if (patientLoadSeqRef.current === seq) {
        setLoadingDetail(false);
      }
    }
  };

  const activeSearchMeta =
    SEARCH_MODES.find((item) => item.id === searchMode) ?? SEARCH_MODES[0];

  const handleSearchModeChange = (nextMode: PatientSearchMode) => {
    setSearchMode(nextMode);
    setSearchError("");
    setSearchResults(null);
  };

  const handleSearchSubmit = async () => {
    if (searching) return;

    const validated = validatePatientSearch(
      searchMode,
      {
        cccd: searchCccd,
        phone: searchPhone,
        fullName: searchName,
        dateOfBirth: searchDob,
      },
      todayIso,
    );

    if (!validated.request) {
      setSearchError(validated.error ?? "Tiêu chí tìm kiếm không hợp lệ.");
      return;
    }

    setSearchError("");
    setWarningNotice("");
    setSearching(true);
    const summaryLabel =
      searchMode === "cccd"
        ? searchCccd.replace(/\D/g, "")
        : searchMode === "phone"
          ? searchPhone.replace(/\D/g, "")
          : [searchName.trim(), searchDob.trim()].filter(Boolean).join(" · ");
    setLastSearchSummary(summaryLabel);

    try {
      const matches = await patientIntakeService.searchPatients(
        validated.request,
      );
      setSearchResults(matches);
      if (matches.length === 0) {
        setNotice(
          `Không tìm thấy bệnh nhân khớp với "${summaryLabel}". Bạn có thể tạo hồ sơ mới.`,
        );
      }
    } catch (err) {
      setSearchResults(null);
      setSearchError(getDetailedErrorMessage(err));
    } finally {
      setSearching(false);
    }
  };

  // Queue metrics & filtering
  const loadedAllCount = Math.max(queueTotalElements, queue.length);
  const counts = useMemo(
    () => ({
      all: loadedAllCount,
      emergency: queue.filter(isEmergencyQueueItem).length,
      outpatient: queue.filter(
        (item) => item.departmentCode === DEPARTMENT_OUTPATIENT_CODE,
      ).length,
    }),
    [loadedAllCount, queue],
  );

  const filteredQueue = useMemo(() => {
    const q = queueSearch.trim().toLowerCase();
    return queue.filter((item) => {
      const matchesFilter =
        queueFilter === "all" ||
        (queueFilter === "EMERGENCY"
          ? isEmergencyQueueItem(item)
          : item.departmentCode === DEPARTMENT_OUTPATIENT_CODE);
      if (!matchesFilter) return false;
      if (!q) return true;
      return (
        item.patientName.toLowerCase().includes(q) ||
        item.patientId.toLowerCase().includes(q) ||
        item.encounterId.toLowerCase().includes(q) ||
        String(item.queueNumber).includes(q)
      );
    });
  }, [queue, queueFilter, queueSearch]);

  const totalPages = Math.max(1, Math.ceil(filteredQueue.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const visibleQueue = useMemo(
    () => filteredQueue.slice((safePage - 1) * pageSize, safePage * pageSize),
    [filteredQueue, safePage, pageSize],
  );

  // Create real encounter in queue
  const handleIntakeSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (submittingIntake) return;
    setIntakeSubmitError("");
    setWarningNotice("");

    if (!activePatient) {
      setIntakeSubmitError(
        "Vui lòng tra cứu hoặc đăng ký bệnh nhân trước khi tiếp nhận khám.",
      );
      return;
    }

    const validated = validateCreateEncounterInput({
      patientId: activePatient.patientId,
      chiefComplaint: intakeComplaint,
      acuityCategory: intakeAcuity,
    });
    setIntakeErrors(validated.errors);
    if (!validated.payload) return;

    setSubmittingIntake(true);
    try {
      const created = await encounterService.createEncounter(validated.payload);
      const paddedTicket = String(created.queueNumber).padStart(2, "0");
      const departmentLabel = formatDepartmentLabel(created.departmentCode);
      setSuccess(
        `Đã tạo lượt khám ${created.encounterId} · ${activePatient.fullName} (${created.patientId}) – ${departmentLabel} (STT #${paddedTicket}).`,
      );
      setNotice(
        `Đã cấp số thứ tự #${paddedTicket} (${departmentLabel}) cho bệnh nhân ${activePatient.fullName}.`,
      );
      if (created.notifyFailed) {
        setWarningNotice(
          `Lưu ý: Hệ thống đã lưu lượt khám ${created.encounterId} nhưng không phát được thông báo tới màn hình ${departmentLabel}. Vui lòng báo trực tiếp cho khoa tiếp nhận.`,
        );
      }
      setIntakeComplaint("");
      setIntakeAcuity("");
      setIntakeErrors({});
      void refreshQueue();
    } catch (err) {
      setIntakeSubmitError(getDetailedErrorMessage(err));
    } finally {
      setSubmittingIntake(false);
    }
  };

  // Switch to registration form with optional prefill from unsuccessful search
  const startNewPatientRegistration = (
    prefill?: Partial<
      Pick<
        PatientRegistrationFormInput,
        "fullName" | "dateOfBirth" | "citizenId" | "phoneNumber"
      >
    >,
  ) => {
    clearActivePatientContext();
    setNewPatient({
      ...EMPTY_REGISTRATION_FORM,
      fullName: prefill?.fullName ?? "",
      dateOfBirth: prefill?.dateOfBirth ?? "",
      citizenId: prefill?.citizenId ?? "",
      phoneNumber: prefill?.phoneNumber ?? "",
    });
    setRegisterErrors({});
    setRegisterApiError("");
    setWarningNotice("");
    setMode("register");
    setNotice("Đang tạo hồ sơ bệnh nhân mới. Mã BN và HSSK sẽ được cấp tự động.");
  };

  // Register patient via POST /v1/patients
  const handleRegisterSubmit = async (andProceedToIntake: boolean) => {
    if (submittingRegister) return;
    setRegisterApiError("");
    setWarningNotice("");

    const validated = validatePatientRegistration(newPatient, todayIso);
    setRegisterErrors(validated.errors);
    if (!validated.payload) return;

    setSubmittingRegister(true);
    try {
      const registered = await patientIntakeService.registerPatient(
        validated.payload,
      );
      const created = registered.patient;
      // Clear previous active patient & registration draft immediately once server persistence succeeds so Patient A never remains shown under Patient B's success banner.
      clearActivePatientContext();
      setNewPatient(EMPTY_REGISTRATION_FORM);
      setRegisterErrors({});
      setMode("intake");

      if (registered.phoneSharedWithOtherPatient) {
        setWarningNotice(
          `Lưu ý: Số điện thoại của ${created.fullName} (${created.patientId}) đang được dùng chung với hồ sơ khác. Vui lòng đối chiếu lại thông tin nếu cần.`,
        );
      }

      if (andProceedToIntake) {
        setSuccess(
          `Đã đăng ký thành công bệnh nhân ${created.fullName} (${created.patientId} · ${created.healthRecordId}).`,
        );
        await loadPatientDetailIntoIntake(
          created.patientId,
          `Đã tạo hồ sơ ${created.fullName} (${created.patientId} · ${created.healthRecordId}). Vui lòng nhập lý do khám để cấp số.`,
        );
      } else {
        setSuccess(
          `Đã lưu hồ sơ bệnh nhân ${created.fullName} (${created.patientId} · ${created.healthRecordId}).`,
        );
        setNotice(
          `Hồ sơ ${created.patientId} đã được lưu trên hệ thống. Bạn có thể tra cứu lại bất cứ lúc nào.`,
        );
      }
    } catch (err) {
      if (err instanceof ApiError && err.fieldErrors) {
        setRegisterErrors((prev) => ({ ...prev, ...err.fieldErrors }));
      }
      setRegisterApiError(getDetailedErrorMessage(err));
    } finally {
      setSubmittingRegister(false);
    }
  };

  const sseIndicator = SSE_INDICATOR_MAP[connectionState];

  return (
    <div className="flex min-h-screen flex-col bg-canvas">
      <TopNav
        user={effectiveUser}
        onLogout={handleLogout}
        title="Bàn Tiếp đón Trung tâm"
      />

      <EmergencyArrivalBanner
        user={effectiveUser}
        arrivals={recentEmergencyArrivals}
        onDismiss={dismissEmergencyArrival}
      />

      {/* Header & Structured Search Hub */}
      <header className="border-b border-border-subtle bg-surface px-4 py-4 sm:px-6">
        <div className="mx-auto max-w-screen-2xl">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <h1 className="font-display text-xl font-bold tracking-tight text-text-primary sm:text-2xl">
                Tiếp Nhận &amp; Điều Phối Khám
              </h1>
              <p className="mt-0.5 text-xs text-text-muted">
                Tra cứu hồ sơ bảo mật, đăng ký bệnh nhân và điều phối hàng đợi
                theo thời gian thực.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 sm:gap-3">
              <div className="inline-flex rounded-xl border border-border-subtle bg-subsurface p-1 shadow-clinical-xs">
                <button
                  type="button"
                  onClick={() => {
                    setMode("intake");
                    setNotice("");
                  }}
                  className={`flex cursor-pointer items-center gap-2 rounded-lg px-3.5 py-1.5 font-heading text-xs font-semibold transition-all ${
                    mode === "intake"
                      ? "bg-surface text-brand-deep shadow-clinical-xs"
                      : "text-text-muted hover:text-text-primary"
                  }`}
                >
                  <ClipboardList className="h-4 w-4" />
                  Tiếp nhận lượt khám
                </button>
                <button
                  type="button"
                  onClick={() => startNewPatientRegistration()}
                  className={`flex cursor-pointer items-center gap-2 rounded-lg px-3.5 py-1.5 font-heading text-xs font-semibold transition-all ${
                    mode === "register"
                      ? "bg-surface text-brand-deep shadow-clinical-xs"
                      : "text-text-muted hover:text-text-primary"
                  }`}
                >
                  <UserPlus className="h-4 w-4" />
                  Đăng ký hồ sơ mới
                </button>
              </div>
            </div>
          </div>

          {/* Structured Patient Search Bar (PII in POST body) */}
          <div className="relative mt-4">
            <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
              <div
                className="inline-flex flex-wrap gap-1 rounded-xl border border-border-subtle bg-subsurface p-1"
                role="tablist"
                aria-label="Tiêu chí tra cứu bệnh nhân"
              >
                {SEARCH_MODES.map((item) => {
                  const active = searchMode === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => handleSearchModeChange(item.id)}
                      className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-3 py-1.5 font-heading text-xs font-semibold transition-all ${
                        active
                          ? "bg-surface text-brand-deep shadow-clinical-xs"
                          : "text-text-muted hover:text-text-primary"
                      }`}
                    >
                      {item.id === "cccd" && (
                        <Shield aria-hidden="true" className="h-3.5 w-3.5" />
                      )}
                      {item.id === "phone" && (
                        <Phone aria-hidden="true" className="h-3.5 w-3.5" />
                      )}
                      {item.id === "name_dob" && (
                        <User aria-hidden="true" className="h-3.5 w-3.5" />
                      )}
                      {item.label}
                    </button>
                  );
                })}
              </div>
              <span className="text-xs text-text-muted">
                {activeSearchMeta.hint}
              </span>
            </div>

            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
              {searchMode === "cccd" && (
                <div className="relative flex flex-1 items-center rounded-xl border border-border-strong bg-surface shadow-clinical-xs transition-all focus-within:border-brand-primary focus-within:ring-3 focus-within:ring-brand-primary/20">
                  <Shield
                    aria-hidden="true"
                    className="ml-3.5 h-4 w-4 shrink-0 text-text-muted"
                  />
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={12}
                    value={searchCccd}
                    aria-label="Tra cứu theo số CCCD"
                    onChange={(event) => {
                      setSearchCccd(event.target.value.replace(/\D/g, ""));
                      setSearchError("");
                    }}
                    onKeyDown={(event) => {
                      if (event.key === "Escape") setSearchResults(null);
                      if (event.key === "Enter") void handleSearchSubmit();
                    }}
                    placeholder="Nhập 12 chữ số CCCD (VD: 079456789123)..."
                    className="w-full bg-transparent px-3 py-2.5 font-mono text-sm text-text-primary placeholder:font-sans placeholder:text-text-muted focus:outline-none focus-visible:!outline-none"
                  />
                  {searchCccd && (
                    <button
                      type="button"
                      onClick={() => {
                        setSearchCccd("");
                        setSearchError("");
                        setSearchResults(null);
                      }}
                      className="mr-3 cursor-pointer rounded p-1 text-text-muted hover:bg-subsurface hover:text-text-primary"
                      aria-label="Xóa số CCCD"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              )}

              {searchMode === "phone" && (
                <div className="relative flex flex-1 items-center rounded-xl border border-border-strong bg-surface shadow-clinical-xs transition-all focus-within:border-brand-primary focus-within:ring-3 focus-within:ring-brand-primary/20">
                  <Phone
                    aria-hidden="true"
                    className="ml-3.5 h-4 w-4 shrink-0 text-text-muted"
                  />
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={10}
                    value={searchPhone}
                    aria-label="Tra cứu theo số điện thoại"
                    onChange={(event) => {
                      setSearchPhone(event.target.value.replace(/\D/g, ""));
                      setSearchError("");
                    }}
                    onKeyDown={(event) => {
                      if (event.key === "Escape") setSearchResults(null);
                      if (event.key === "Enter") void handleSearchSubmit();
                    }}
                    placeholder="Nhập 10 chữ số điện thoại (VD: 0902345567)..."
                    className="w-full bg-transparent px-3 py-2.5 font-mono text-sm text-text-primary placeholder:font-sans placeholder:text-text-muted focus:outline-none focus-visible:!outline-none"
                  />
                  {searchPhone && (
                    <button
                      type="button"
                      onClick={() => {
                        setSearchPhone("");
                        setSearchError("");
                        setSearchResults(null);
                      }}
                      className="mr-3 cursor-pointer rounded p-1 text-text-muted hover:bg-subsurface hover:text-text-primary"
                      aria-label="Xóa số điện thoại"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              )}

              {searchMode === "name_dob" && (
                <div className="grid flex-1 gap-2 sm:grid-cols-[minmax(0,1fr)_13rem]">
                  <div className="relative flex items-center rounded-xl border border-border-strong bg-surface shadow-clinical-xs transition-all focus-within:border-brand-primary focus-within:ring-3 focus-within:ring-brand-primary/20">
                    <User
                      aria-hidden="true"
                      className="ml-3.5 h-4 w-4 shrink-0 text-text-muted"
                    />
                    <input
                      type="text"
                      maxLength={100}
                      value={searchName}
                      aria-label="Họ và tên bệnh nhân"
                      onChange={(event) => {
                        setSearchName(event.target.value);
                        setSearchError("");
                      }}
                      onKeyDown={(event) => {
                        if (event.key === "Escape") setSearchResults(null);
                        if (event.key === "Enter") void handleSearchSubmit();
                      }}
                      placeholder="Họ và tên (có dấu hoặc không dấu)..."
                      className="w-full bg-transparent px-3 py-2.5 font-sans text-sm text-text-primary placeholder:text-text-muted focus:outline-none focus-visible:!outline-none"
                    />
                    {searchName && (
                      <button
                        type="button"
                        onClick={() => {
                          setSearchName("");
                          setSearchError("");
                          setSearchResults(null);
                        }}
                        className="mr-2.5 cursor-pointer rounded p-1 text-text-muted hover:bg-subsurface hover:text-text-primary"
                        aria-label="Xóa họ tên"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                  <div className="relative flex items-center rounded-xl border border-border-strong bg-surface shadow-clinical-xs transition-all focus-within:border-brand-primary focus-within:ring-3 focus-within:ring-brand-primary/20">
                    <Calendar
                      aria-hidden="true"
                      className="ml-3 h-4 w-4 shrink-0 text-text-muted"
                    />
                    <input
                      type="date"
                      max={todayIso}
                      value={searchDob}
                      aria-label="Ngày sinh"
                      onChange={(event) => {
                        setSearchDob(event.target.value);
                        setSearchError("");
                      }}
                      onKeyDown={(event) => {
                        if (event.key === "Escape") setSearchResults(null);
                        if (event.key === "Enter") void handleSearchSubmit();
                      }}
                      className="w-full bg-transparent px-2.5 py-2.5 font-mono text-sm text-text-primary focus:outline-none focus-visible:!outline-none"
                    />
                  </div>
                </div>
              )}

              <Button
                type="button"
                disabled={searching || loadingDetail}
                onClick={() => void handleSearchSubmit()}
                className="interactive-tactile inline-flex shrink-0 items-center justify-center gap-1.5 font-semibold !text-xs sm:w-auto"
              >
                <Search aria-hidden="true" className="h-3.5 w-3.5" />
                {searching ? "Đang tìm…" : "Tìm kiếm"}
              </Button>
            </div>

            {searchError && (
              <p
                role="alert"
                className="mt-1.5 text-xs font-medium text-critical"
              >
                {searchError}
              </p>
            )}

            {/* Server Search Results Panel */}
            {searchResults !== null && (
              <div className="mt-2 rounded-xl border border-border-subtle bg-surface p-3 shadow-clinical-md">
                <div className="mb-2 flex items-center justify-between gap-2 px-1">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-text-muted">
                    Kết quả từ máy chủ ({searchResults.length})
                  </span>
                  <button
                    type="button"
                    onClick={() => setSearchResults(null)}
                    className="cursor-pointer rounded px-2 py-0.5 text-xs font-medium text-text-muted hover:bg-subsurface hover:text-text-primary"
                  >
                    Đóng
                  </button>
                </div>
                {searchResults.length === 0 ? (
                  <div className="p-3 text-center text-sm text-text-muted">
                    <p>
                      Không tìm thấy hồ sơ khớp với "{lastSearchSummary}".
                    </p>
                    <Button
                      type="button"
                      variant="ghost"
                      onClick={() => {
                        setSearchResults(null);
                        startNewPatientRegistration({
                          citizenId:
                            searchMode === "cccd"
                              ? searchCccd.replace(/\D/g, "")
                              : "",
                          phoneNumber:
                            searchMode === "phone"
                              ? searchPhone.replace(/\D/g, "")
                              : "",
                          fullName:
                            searchMode === "name_dob"
                              ? searchName.trim()
                              : "",
                          dateOfBirth:
                            searchMode === "name_dob" ? searchDob.trim() : "",
                        });
                      }}
                      className="mt-2 !text-xs text-brand-deep underline"
                    >
                      + Tạo hồ sơ mới cho bệnh nhân này
                    </Button>
                  </div>
                ) : (
                  <div className="max-h-72 space-y-1.5 overflow-y-auto">
                    {searchResults.map((patient) => (
                      <button
                        key={patient.patientId}
                        type="button"
                        disabled={loadingDetail}
                        onClick={() =>
                          void loadPatientDetailIntoIntake(patient.patientId)
                        }
                        className="flex w-full cursor-pointer items-center justify-between rounded-lg border border-transparent p-2.5 text-left transition-colors hover:border-brand-primary/25 hover:bg-brand-surface/50"
                      >
                        <div className="flex items-center gap-3">
                          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-brand-surface font-heading text-xs font-bold text-brand-deep">
                            {patient.fullName.slice(0, 1)}
                          </div>
                          <div>
                            <p className="font-heading text-sm font-semibold text-text-primary">
                              {patient.fullName} ·{" "}
                              <span className="font-mono text-xs font-bold text-brand-deep">
                                {patient.patientId}
                              </span>
                            </p>
                            <p className="text-xs text-text-muted">
                              {formatPatientGender(patient.gender)} ·{" "}
                              {calculateAge(patient.dateOfBirth)} tuổi (
                              {patient.dateOfBirth}) · CCCD:{" "}
                              <span className="font-mono">
                                {patient.citizenIdMasked || "Chưa có"}
                              </span>{" "}
                              · SĐT:{" "}
                              <span className="font-mono">
                                {patient.phoneNumberMasked || "Chưa có"}
                              </span>
                            </p>
                          </div>
                        </div>
                        <span className="shrink-0 text-xs font-semibold text-brand-deep">
                          {loadingDetail ? "Đang mở…" : "Tiếp nhận →"}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          {warningNotice && (
            <div
              role="alert"
              className="animate-fade-in mt-3 flex items-start justify-between gap-2 rounded-xl border border-warning/30 bg-warning-bg p-3 text-sm text-warning"
            >
              <div className="flex items-start gap-2">
                <AlertTriangle
                  aria-hidden="true"
                  className="mt-0.5 h-4 w-4 shrink-0"
                />
                <p className="text-xs font-medium leading-relaxed">
                  {warningNotice}
                </p>
              </div>
              <button
                type="button"
                aria-label="Đóng cảnh báo"
                onClick={() => setWarningNotice("")}
                className="cursor-pointer rounded p-0.5 text-warning hover:bg-surface/40"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          {notice && (
            <div
              role="status"
              className="animate-fade-in mt-3 flex items-start gap-2 rounded-xl border border-info/20 bg-info-bg p-3 text-sm text-info"
            >
              <Info aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" />
              <p className="text-xs font-medium leading-relaxed">{notice}</p>
            </div>
          )}
        </div>
      </header>

      {/* Main Split-Screen Workspace */}
      <main className="mx-auto grid w-full max-w-screen-2xl flex-1 gap-5 p-4 sm:p-6 xl:grid-cols-[minmax(0,44fr)_minmax(0,56fr)]">
        {/* LEFT PANE: Intake or New Patient Registration */}
        <div className="min-w-0 space-y-5">
          {mode === "intake" ? (
            <div className="overflow-hidden rounded-2xl border border-border-subtle bg-surface shadow-clinical-xs">
              <div className="border-b border-border-subtle bg-brand-surface/40 p-5">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3.5">
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-brand-deep font-heading text-base font-bold text-surface shadow-clinical-xs">
                      {activePatient?.fullName
                        ? activePatient.fullName.slice(0, 1)
                        : "?"}
                    </div>
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="font-display text-lg font-bold text-text-primary">
                          {activePatient?.fullName || "Chưa chọn bệnh nhân"}
                        </h2>
                        {activePatient && (
                          <span className="whitespace-nowrap rounded-full border border-brand-primary/30 bg-surface px-2.5 py-0.5 font-mono text-xs font-bold text-brand-deep">
                            {activePatient.patientId}
                          </span>
                        )}
                        {activePatient && (
                          <span className="whitespace-nowrap rounded-full border border-border-subtle bg-canvas px-2.5 py-0.5 font-mono text-[11px] font-semibold text-text-secondary">
                            {activePatient.healthRecordId}
                          </span>
                        )}
                      </div>
                      {activePatient && (
                        <p className="mt-1 text-xs text-text-secondary">
                          {formatPatientGender(activePatient.gender)} ·{" "}
                          {calculateAge(activePatient.dateOfBirth)} tuổi (Sinh{" "}
                          {activePatient.dateOfBirth}) · Đăng ký{" "}
                          {activePatient.registrationDate}
                        </p>
                      )}
                    </div>
                  </div>

                  {activePatient && (
                    <Tooltip content="Đổi sang bệnh nhân khác để tiếp nhận">
                      <Button
                        type="button"
                        variant="ghost"
                        onClick={() => {
                          clearActivePatientContext();
                          resetSearch();
                        }}
                        className="interactive-tactile shrink-0 !gap-1.5 !px-2.5 !py-1.5 !text-xs text-text-muted hover:text-text-primary"
                      >
                        <RefreshCw className="size-3.5" />
                        Đổi
                      </Button>
                    </Tooltip>
                  )}
                </div>

                {/* Masked Identity Summary with Audited Unmask */}
                {activePatient && (
                  <div className="mt-4 space-y-2.5 border-t border-border-subtle/80 pt-3.5">
                    {unmaskError && (
                      <p
                        role="alert"
                        className="rounded-lg border border-critical-border bg-critical-bg px-3 py-2 text-xs font-medium text-critical"
                      >
                        {unmaskError}
                      </p>
                    )}
                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                      <MaskedValueBadge
                        key={`${activePatient.patientId}-cccd`}
                        id="patient-badge-cccd"
                        label="Số CCCD / Định danh"
                        masked={activePatient.citizenIdMasked}
                        onError={setUnmaskError}
                        onUnmask={() =>
                          patientIntakeService.unmaskPatientField(
                            activePatient.patientId,
                            "CITIZEN_ID" as PiiAttribute,
                          )
                        }
                        icon={<Shield className="size-4" />}
                      />

                      <MaskedValueBadge
                        key={`${activePatient.patientId}-phone`}
                        id="patient-badge-phone"
                        label="Số điện thoại cá nhân"
                        masked={activePatient.phoneNumberMasked}
                        onError={setUnmaskError}
                        onUnmask={() =>
                          patientIntakeService.unmaskPatientField(
                            activePatient.patientId,
                            "PHONE_NUMBER" as PiiAttribute,
                          )
                        }
                        icon={<Phone className="size-4" />}
                      />

                      <div className="sm:col-span-2">
                        <MaskedValueBadge
                          key={`${activePatient.patientId}-emergency`}
                          id="patient-badge-emergency-phone"
                          label={`SĐT Khẩn cấp (${
                            activePatient.emergencyContactName || "Người thân"
                          })`}
                          masked={activePatient.emergencyContactPhoneMasked}
                          onError={setUnmaskError}
                          onUnmask={() =>
                            patientIntakeService.unmaskPatientField(
                              activePatient.patientId,
                              "EMERGENCY_CONTACT_PHONE" as PiiAttribute,
                            )
                          }
                          icon={<ShieldAlert className="size-4" />}
                        />
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {!activePatient ? (
                <div className="p-8 text-center">
                  <User className="mx-auto mb-3 h-12 w-12 text-border-strong" />
                  <h3 className="font-display text-base font-semibold text-text-primary">
                    Chưa có bệnh nhân nào được chọn
                  </h3>
                  <p className="mx-auto mt-1 max-w-sm text-xs text-text-muted">
                    Tra cứu bệnh nhân theo CCCD, SĐT hoặc Họ tên + Ngày sinh ở
                    thanh tìm kiếm phía trên, hoặc đăng ký hồ sơ mới nếu bệnh
                    nhân khám lần đầu.
                  </p>
                  <div className="mt-4 flex justify-center">
                    <Button
                      type="button"
                      onClick={() => startNewPatientRegistration()}
                      className="!text-xs"
                    >
                      + Đăng ký hồ sơ mới
                    </Button>
                  </div>
                </div>
              ) : (
                <form
                  onSubmit={(event) => void handleIntakeSubmit(event)}
                  className="space-y-5 p-5"
                >
                  <div className="flex items-center gap-2 border-b border-border-subtle pb-3">
                    <ClipboardList className="h-4 w-4 text-brand-deep" />
                    <h3 className="font-display text-sm font-bold text-text-primary">
                      Lượt khám hôm nay
                    </h3>
                  </div>

                  {intakeSubmitError && (
                    <div
                      role="alert"
                      className="rounded-xl border border-critical-border bg-critical-bg p-3 text-xs font-medium text-critical"
                    >
                      {intakeSubmitError}
                    </div>
                  )}

                  <div>
                    <label
                      htmlFor="intake-complaint"
                      className="mb-1.5 block text-xs font-semibold text-text-secondary"
                    >
                      Lý do đến khám / Triệu chứng ban đầu{" "}
                      <span className="text-critical">*</span>
                    </label>
                    <TextArea
                      id="intake-complaint"
                      rows={3}
                      maxLength={255}
                      value={intakeComplaint}
                      disabled={submittingIntake}
                      onChange={(event) => {
                        setIntakeComplaint(event.target.value.slice(0, 255));
                        setIntakeErrors((prev) => ({
                          ...prev,
                          complaint: "",
                        }));
                        setIntakeSubmitError("");
                      }}
                      placeholder="Mô tả triệu chứng chính (tối thiểu 3 ký tự)..."
                      aria-invalid={!!intakeErrors.complaint}
                      className={
                        intakeErrors.complaint
                          ? "border-critical"
                          : "!border-border-strong !bg-surface"
                      }
                    />
                    <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                      {intakeErrors.complaint ? (
                        <p className="font-medium text-critical">
                          {intakeErrors.complaint}
                        </p>
                      ) : (
                        <span />
                      )}
                      <span className="font-mono text-text-muted">
                        {intakeComplaint.length}/255
                      </span>
                    </div>

                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {QUICK_COMPLAINTS.map((chip) => (
                        <button
                          key={chip}
                          type="button"
                          onClick={() => {
                            setIntakeComplaint(chip);
                            setIntakeErrors((prev) => ({
                              ...prev,
                              complaint: "",
                            }));
                          }}
                          className="interactive-tactile cursor-pointer rounded-lg border border-border-subtle bg-subsurface px-2.5 py-1 text-xs text-text-secondary transition-colors hover:border-brand-primary/40 hover:bg-brand-surface hover:text-brand-deep"
                        >
                          + {chip}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Binary Clinical Acuity Selector (REQ-ADM-03) */}
                  <fieldset className="space-y-3">
                    <legend className="text-xs font-semibold text-text-secondary">
                      Phân loại tuyến khám lâm sàng{" "}
                      <span className="text-critical">*</span>
                    </legend>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <label
                        className={`interactive-peek cursor-pointer rounded-xl border-2 p-4 transition-all ${
                          intakeAcuity === "EMERGENCY"
                            ? "border-sptt-red-border bg-sptt-red-bg shadow-[var(--halo-red-alert)]"
                            : "border-border-subtle bg-surface hover:border-critical/40"
                        }`}
                      >
                        <input
                          type="radio"
                          name="intake-acuity"
                          value="EMERGENCY"
                          checked={intakeAcuity === "EMERGENCY"}
                          onChange={() => {
                            setIntakeAcuity("EMERGENCY");
                            setIntakeErrors((prev) => ({
                              ...prev,
                              acuity: "",
                            }));
                          }}
                          className="sr-only"
                        />
                        <div className="flex items-start gap-3">
                          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-critical text-surface shadow-clinical-xs">
                            <Siren className="h-5 w-5" />
                          </span>
                          <div>
                            <strong className="block font-heading text-sm font-bold text-sptt-red">
                              Cấp cứu (Ưu tiên 1)
                            </strong>
                            <span className="mt-0.5 block text-xs text-text-muted">
                              Chuyển ngay đến Khoa Cấp cứu
                            </span>
                          </div>
                        </div>
                      </label>

                      <label
                        className={`interactive-peek cursor-pointer rounded-xl border-2 p-4 transition-all ${
                          intakeAcuity === "NON_EMERGENCY"
                            ? "border-brand-primary bg-brand-surface shadow-clinical-xs"
                            : "border-border-subtle bg-surface hover:border-brand-primary/40"
                        }`}
                      >
                        <input
                          type="radio"
                          name="intake-acuity"
                          value="NON_EMERGENCY"
                          checked={intakeAcuity === "NON_EMERGENCY"}
                          onChange={() => {
                            setIntakeAcuity("NON_EMERGENCY");
                            setIntakeErrors((prev) => ({
                              ...prev,
                              acuity: "",
                            }));
                          }}
                          className="sr-only"
                        />
                        <div className="flex items-start gap-3">
                          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-brand-deep text-surface shadow-clinical-xs">
                            <Building2 className="h-5 w-5" />
                          </span>
                          <div>
                            <strong className="block font-heading text-sm font-bold text-brand-deep">
                              Khám thường (Ưu tiên 2)
                            </strong>
                            <span className="mt-0.5 block text-xs text-text-muted">
                              Điều phối vào Phòng khám Ngoại trú
                            </span>
                          </div>
                        </div>
                      </label>
                    </div>
                    {intakeErrors.acuity && (
                      <p className="text-xs font-medium text-critical">
                        {intakeErrors.acuity}
                      </p>
                    )}
                  </fieldset>

                  {/* Server-assigned Department Routing Preview */}
                  <div
                    className="rounded-xl border border-border-subtle bg-canvas p-3.5"
                    aria-live="polite"
                  >
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-text-muted">
                      Định tuyến tự động theo phân loại
                    </p>
                    <p className="mt-1 text-xs font-semibold text-text-primary">
                      {!intakeAcuity
                        ? "— Chọn Cấp cứu hoặc Khám thường để xem khoa tiếp nhận —"
                        : intakeAcuity === "EMERGENCY"
                          ? `${formatDepartmentLabel(DEPARTMENT_EMERGENCY_CODE)} · Mức ưu tiên 1`
                          : `${formatDepartmentLabel(DEPARTMENT_OUTPATIENT_CODE)} · Mức ưu tiên 2`}
                    </p>
                  </div>

                  <div className="flex flex-col-reverse gap-2.5 border-t border-border-subtle pt-3 sm:flex-row sm:items-center sm:justify-end">
                    <Button
                      type="submit"
                      disabled={!intakeAcuity || submittingIntake}
                      className="interactive-tactile !gap-1.5 !px-5 font-semibold !text-xs shadow-clinical-sm"
                    >
                      <CheckCircle2 className="size-4" />
                      {submittingIntake ? "Đang cấp số…" : "Cấp số thứ tự"}
                    </Button>
                  </div>
                </form>
              )}
            </div>
          ) : (
            /* MODE B: Register New Patient */
            <div className="animate-fade-in overflow-hidden rounded-2xl border border-border-subtle bg-surface shadow-clinical-xs">
              <div className="border-b border-border-subtle bg-brand-surface/40 p-5">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-3">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-deep text-surface shadow-clinical-xs">
                      <UserPlus className="h-5 w-5" />
                    </div>
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="font-display text-lg font-bold text-text-primary">
                          Đăng Ký Hồ Sơ Bệnh Nhân Mới
                        </h2>
                        <span className="shrink-0 whitespace-nowrap rounded-full bg-normal-bg px-2.5 py-0.5 font-mono text-xs font-semibold text-normal">
                          Mã BN do hệ thống cấp tự động
                        </span>
                      </div>
                    </div>
                  </div>
                  <Button
                    type="button"
                    variant="ghost"
                    disabled={submittingRegister}
                    onClick={() => setMode("intake")}
                    className="shrink-0 whitespace-nowrap !px-3 !py-1.5 !text-xs text-text-muted hover:text-text-primary"
                  >
                    ← Quay lại tiếp nhận
                  </Button>
                </div>
              </div>

              <div className="space-y-6 p-5">
                {registerApiError && (
                  <div
                    role="alert"
                    className="rounded-xl border border-critical-border bg-critical-bg p-3.5 text-xs font-medium text-critical"
                  >
                    {registerApiError}
                  </div>
                )}

                <section>
                  <h3 className="mb-3 flex items-center gap-1.5 font-heading text-xs font-bold uppercase tracking-wider text-brand-deep">
                    <User className="size-3.5" /> 1. Thông tin cá nhân
                  </h3>
                  <div className="grid gap-3.5 sm:grid-cols-2">
                    <Field
                      label="Họ và tên bệnh nhân"
                      htmlFor="reg-name"
                      required
                      error={registerErrors.fullName}
                    >
                      <TextInput
                        id="reg-name"
                        value={newPatient.fullName}
                        onChange={(event) => {
                          setNewPatient({
                            ...newPatient,
                            fullName: event.target.value,
                          });
                          setRegisterErrors((prev) => ({
                            ...prev,
                            fullName: "",
                          }));
                        }}
                        placeholder="Ví dụ: Nguyễn Văn An"
                        aria-invalid={!!registerErrors.fullName}
                        className={
                          registerErrors.fullName
                            ? "border-critical"
                            : "!border-border-strong !bg-surface"
                        }
                      />
                    </Field>

                    <Field
                      label="Ngày sinh"
                      htmlFor="reg-birthdate"
                      required
                      error={registerErrors.dateOfBirth}
                    >
                      <input
                        id="reg-birthdate"
                        type="date"
                        value={newPatient.dateOfBirth}
                        max={todayIso}
                        onChange={(event) => {
                          setNewPatient({
                            ...newPatient,
                            dateOfBirth: event.target.value,
                          });
                          setRegisterErrors((prev) => ({
                            ...prev,
                            dateOfBirth: "",
                          }));
                        }}
                        aria-invalid={!!registerErrors.dateOfBirth}
                        className={`${INPUT_CLASS} ${
                          registerErrors.dateOfBirth
                            ? "border-critical bg-critical-bg"
                            : ""
                        }`}
                      />
                    </Field>

                    <Field
                      label="Giới tính"
                      htmlFor="reg-gender"
                      required
                      error={registerErrors.gender}
                    >
                      <select
                        id="reg-gender"
                        value={newPatient.gender}
                        onChange={(event) =>
                          setNewPatient({
                            ...newPatient,
                            gender: event.target.value as Gender,
                          })
                        }
                        className={INPUT_CLASS}
                      >
                        <option value="MALE">Nam</option>
                        <option value="FEMALE">Nữ</option>
                        <option value="OTHER">Khác</option>
                      </select>
                    </Field>

                    <Field
                      label="Số CCCD / Định danh (12 số, tùy chọn)"
                      htmlFor="reg-cccd"
                      error={registerErrors.citizenId}
                    >
                      <TextInput
                        id="reg-cccd"
                        value={newPatient.citizenId}
                        onChange={(event) => {
                          setNewPatient({
                            ...newPatient,
                            citizenId: event.target.value
                              .replace(/\D/g, "")
                              .slice(0, 12),
                          });
                          setRegisterErrors((prev) => ({
                            ...prev,
                            citizenId: "",
                          }));
                        }}
                        placeholder="079xxxxxxxxx"
                        maxLength={12}
                        aria-invalid={!!registerErrors.citizenId}
                        className={`font-mono ${
                          registerErrors.citizenId
                            ? "border-critical"
                            : "!border-border-strong !bg-surface"
                        }`}
                      />
                    </Field>
                  </div>
                </section>

                <section className="border-t border-border-subtle pt-4">
                  <h3 className="mb-3 flex items-center gap-1.5 font-heading text-xs font-bold uppercase tracking-wider text-brand-deep">
                    <Phone className="size-3.5" /> 2. Liên lạc &amp; Bảo hiểm y
                    tế
                  </h3>
                  <div className="grid gap-3.5 sm:grid-cols-2">
                    <Field
                      label="Số điện thoại cá nhân"
                      htmlFor="reg-phone"
                      required
                      error={registerErrors.phoneNumber}
                    >
                      <TextInput
                        id="reg-phone"
                        value={newPatient.phoneNumber}
                        onChange={(event) => {
                          setNewPatient({
                            ...newPatient,
                            phoneNumber: event.target.value
                              .replace(/\D/g, "")
                              .slice(0, 10),
                          });
                          setRegisterErrors((prev) => ({
                            ...prev,
                            phoneNumber: "",
                          }));
                        }}
                        placeholder="090xxxxxxx"
                        maxLength={10}
                        aria-invalid={!!registerErrors.phoneNumber}
                        className={`font-mono ${
                          registerErrors.phoneNumber
                            ? "border-critical"
                            : "!border-border-strong !bg-surface"
                        }`}
                      />
                    </Field>

                    <Field
                      label="Số thẻ BHYT (Tùy chọn)"
                      htmlFor="reg-insurance"
                      error={registerErrors.healthInsuranceNumber}
                    >
                      <TextInput
                        id="reg-insurance"
                        value={newPatient.healthInsuranceNumber}
                        onChange={(event) => {
                          setNewPatient({
                            ...newPatient,
                            healthInsuranceNumber:
                              event.target.value.toUpperCase(),
                          });
                          setRegisterErrors((prev) => ({
                            ...prev,
                            healthInsuranceNumber: "",
                          }));
                        }}
                        placeholder="DN4791234567890"
                        maxLength={20}
                        aria-invalid={!!registerErrors.healthInsuranceNumber}
                        className={`font-mono uppercase ${
                          registerErrors.healthInsuranceNumber
                            ? "border-critical"
                            : "!border-border-strong !bg-surface"
                        }`}
                      />
                    </Field>

                    <div className="sm:col-span-2">
                      <Field
                        label="Địa chỉ thường trú (Tùy chọn)"
                        htmlFor="reg-address"
                        error={registerErrors.address}
                      >
                        <TextArea
                          id="reg-address"
                          rows={2}
                          value={newPatient.address}
                          onChange={(event) => {
                            setNewPatient({
                              ...newPatient,
                              address: event.target.value.slice(0, 255),
                            });
                            setRegisterErrors((prev) => ({
                              ...prev,
                              address: "",
                            }));
                          }}
                          placeholder="Số nhà, đường, phường/xã, quận/huyện, tỉnh/thành phố"
                          aria-invalid={!!registerErrors.address}
                          className={
                            registerErrors.address
                              ? "border-critical"
                              : "!border-border-strong !bg-surface"
                          }
                        />
                      </Field>
                    </div>
                  </div>
                </section>

                <section className="border-t border-border-subtle pt-4">
                  <div className="rounded-xl border border-amber-200/60 bg-amber-50/50 p-4">
                    <h3 className="mb-2 flex items-center gap-1.5 font-heading text-xs font-bold uppercase tracking-wider text-amber-900">
                      <ShieldAlert className="size-3.5" /> 3. Người liên hệ khẩn
                      cấp
                    </h3>

                    <div className="grid gap-3.5 sm:grid-cols-2">
                      <Field
                        label="Họ tên người liên hệ"
                        htmlFor="reg-emergency-contact"
                        required
                        error={registerErrors.emergencyContactName}
                      >
                        <TextInput
                          id="reg-emergency-contact"
                          value={newPatient.emergencyContactName}
                          onChange={(event) => {
                            setNewPatient({
                              ...newPatient,
                              emergencyContactName: event.target.value,
                            });
                            setRegisterErrors((prev) => ({
                              ...prev,
                              emergencyContactName: "",
                            }));
                          }}
                          placeholder="Ví dụ: Nguyễn Thị Lan (Vợ/Thân nhân)"
                          aria-invalid={!!registerErrors.emergencyContactName}
                          className={
                            registerErrors.emergencyContactName
                              ? "border-critical"
                              : "!border-border-strong !bg-surface"
                          }
                        />
                      </Field>

                      <Field
                        label="Số điện thoại khẩn cấp"
                        htmlFor="reg-emergency-phone"
                        required
                        error={registerErrors.emergencyContactPhone}
                      >
                        <TextInput
                          id="reg-emergency-phone"
                          value={newPatient.emergencyContactPhone}
                          onChange={(event) => {
                            setNewPatient({
                              ...newPatient,
                              emergencyContactPhone: event.target.value
                                .replace(/\D/g, "")
                                .slice(0, 10),
                            });
                            setRegisterErrors((prev) => ({
                              ...prev,
                              emergencyContactPhone: "",
                            }));
                          }}
                          placeholder="091xxxxxxx"
                          maxLength={10}
                          aria-invalid={!!registerErrors.emergencyContactPhone}
                          className={`font-mono ${
                            registerErrors.emergencyContactPhone
                              ? "border-critical"
                              : "!border-border-strong !bg-surface"
                          }`}
                        />
                      </Field>
                    </div>
                  </div>
                </section>

                <div className="flex flex-col-reverse gap-2.5 border-t border-border-subtle pt-4 sm:flex-row sm:items-center sm:justify-end">
                  <Button
                    type="button"
                    variant="ghost"
                    disabled={submittingRegister}
                    onClick={() => setMode("intake")}
                    className="border border-border-subtle !text-xs"
                  >
                    Hủy bỏ
                  </Button>
                  <Button
                    type="button"
                    variant="secondary"
                    disabled={submittingRegister}
                    onClick={() => void handleRegisterSubmit(false)}
                    className="!text-xs"
                  >
                    Chỉ lưu hồ sơ
                  </Button>
                  <Button
                    type="button"
                    disabled={submittingRegister}
                    onClick={() => void handleRegisterSubmit(true)}
                    className="interactive-tactile !gap-1.5 !text-xs font-semibold shadow-clinical-sm"
                  >
                    <Check className="size-4" />
                    {submittingRegister
                      ? "Đang đăng ký…"
                      : "Tạo hồ sơ & Tiếp nhận khám ngay"}
                  </Button>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* RIGHT PANE: Real-time Waiting Queue + SSE */}
        <section
          className="min-w-0 self-start overflow-hidden rounded-2xl border border-border-subtle bg-surface shadow-clinical-xs"
          aria-labelledby="queue-title"
        >
          <div className="border-b border-border-subtle p-5">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2
                  id="queue-title"
                  className="font-display text-base font-bold text-text-primary"
                >
                  Danh Sách Chờ Khám
                </h2>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <Tooltip content="Trạng thái kết nối luồng sự kiện SSE (/encounters/queue/stream)">
                  <span
                    className={`inline-flex cursor-help items-center gap-2 rounded-full border px-3 py-1 text-xs font-semibold shadow-clinical-xs ${sseIndicator.badgeClass}`}
                  >
                    <span className="relative flex h-2 w-2">
                      {sseIndicator.ping && (
                        <span
                          className={`absolute inline-flex h-full w-full animate-ping rounded-full opacity-60 ${sseIndicator.dotClass}`}
                        />
                      )}
                      <span
                        className={`relative inline-flex h-2 w-2 rounded-full ${sseIndicator.dotClass}`}
                      />
                    </span>
                    {sseIndicator.label}
                  </span>
                </Tooltip>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={queueRefreshing || queueLoading}
                  onClick={() => void refreshQueue()}
                  className="border border-border-subtle !px-2.5 !py-1 !text-xs"
                >
                  <RefreshCw
                    aria-hidden="true"
                    className={`h-3.5 w-3.5 ${queueRefreshing ? "animate-spin" : ""}`}
                  />
                  Làm mới
                </Button>
              </div>
            </div>

            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex gap-1.5 overflow-x-auto pb-1" role="tablist">
                {[
                  { id: "all" as const, label: `Tất cả (${counts.all})` },
                  {
                    id: "EMERGENCY" as const,
                    label: `Cấp cứu (${counts.emergency})`,
                  },
                  {
                    id: "NON_EMERGENCY" as const,
                    label: `Ngoại trú (${counts.outpatient})`,
                  },
                ].map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={queueFilter === tab.id}
                    onClick={() => {
                      setQueueFilter(tab.id);
                      setPage(1);
                    }}
                    className={`cursor-pointer whitespace-nowrap rounded-lg px-3 py-1.5 font-heading text-xs font-semibold transition-all ${
                      queueFilter === tab.id
                        ? "border border-brand-primary bg-brand-surface text-brand-deep shadow-clinical-xs"
                        : "border border-border-subtle text-text-muted hover:bg-subsurface hover:text-text-primary"
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              <div className="relative min-w-44">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-text-muted" />
                <input
                  type="text"
                  value={queueSearch}
                  onChange={(event) => {
                    setQueueSearch(event.target.value);
                    setPage(1);
                  }}
                  placeholder="Lọc tên / Mã BN / STT..."
                  aria-label="Lọc danh sách chờ theo tên, mã bệnh nhân hoặc số thứ tự"
                  className="w-full rounded-lg border border-border-subtle bg-subsurface py-1 pl-8 pr-2.5 text-xs text-text-primary focus:border-brand-primary focus:bg-surface focus:outline-none focus:ring-2 focus:ring-brand-primary/20 focus-visible:!outline-none"
                />
              </div>
            </div>

            {recentCall && (
              <div
                role="status"
                className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-normal/30 bg-normal-bg px-3.5 py-2.5 text-xs font-medium text-normal"
              >
                <span>
                  Mời bệnh nhân STT #
                  <strong>
                    {String(recentCall.queueNumber).padStart(2, "0")}
                  </strong>{" "}
                  ({formatDepartmentLabel(recentCall.departmentCode)}) vào phòng
                  khám · BS. <strong>{recentCall.doctorName}</strong>
                </span>
                <button
                  type="button"
                  onClick={clearRecentCall}
                  className="cursor-pointer font-semibold underline"
                >
                  Đóng
                </button>
              </div>
            )}

            {queueError && (
              <div
                role="alert"
                className="mt-3 rounded-xl border border-critical-border bg-critical-bg px-3.5 py-2.5 text-xs font-medium text-critical"
              >
                {queueError}
              </div>
            )}

            {queueHasMore && (
              <div
                role="status"
                className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-warning/30 bg-warning-bg px-3.5 py-2.5 text-xs font-medium text-warning"
              >
                <span>
                  Đang hiển thị {queue.length} / {loadedAllCount} lượt chờ từ
                  máy chủ. Một số lượt chờ ở các trang sau chưa được tải.
                </span>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={queueLoadingMore || queueLoading}
                  onClick={() => void loadMoreQueue()}
                  className="border border-warning/40 bg-surface !px-2.5 !py-1 !text-xs text-warning"
                >
                  {queueLoadingMore ? "Đang tải thêm…" : "Tải thêm lượt chờ"}
                </Button>
              </div>
            )}
          </div>

          {/* Queue Table */}
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-border-subtle bg-subsurface/70 text-xs font-semibold text-text-secondary">
                <tr>
                  <th className="whitespace-nowrap px-4 py-3">STT / Mã BN</th>
                  <th className="whitespace-nowrap px-4 py-3">Họ và tên</th>
                  <th className="whitespace-nowrap px-4 py-3">Phân loại</th>
                  <th className="whitespace-nowrap px-4 py-3">
                    Khoa tiếp nhận
                  </th>
                  <th className="whitespace-nowrap px-4 py-3">Thời gian</th>
                  <th className="whitespace-nowrap px-4 py-3">Trạng thái</th>
                  <th className="whitespace-nowrap px-4 py-3 text-right">
                    Thao tác
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-subtle">
                {queueLoading && !queue.length ? (
                  <tr>
                    <td
                      colSpan={7}
                      className="p-8 text-center text-xs text-text-muted"
                    >
                      Đang tải hàng đợi tiếp đón từ máy chủ…
                    </td>
                  </tr>
                ) : visibleQueue.length === 0 ? (
                  <tr>
                    <td
                      colSpan={7}
                      className="p-8 text-center text-xs text-text-muted"
                    >
                      Không có lượt chờ nào phù hợp với bộ lọc hiện tại.
                    </td>
                  </tr>
                ) : (
                  visibleQueue.map((item) => {
                    const emergency = isEmergencyQueueItem(item);
                    const departmentLabel = formatDepartmentLabel(
                      item.departmentCode || DEPARTMENT_EMERGENCY_CODE,
                    );
                    return (
                      <tr
                        key={item.encounterId}
                        className={`transition-colors ${
                          emergency
                            ? "bg-critical-bg/30 hover:bg-critical-bg/50"
                            : "hover:bg-canvas"
                        }`}
                      >
                        <td className="whitespace-nowrap px-4 py-3.5">
                          <div className="flex items-center gap-1.5">
                            <span className="font-mono text-xs font-bold text-text-primary">
                              #{String(item.queueNumber).padStart(2, "0")}
                            </span>
                            <span className="font-mono text-xs text-brand-deep">
                              {item.patientId}
                            </span>
                          </div>
                        </td>

                        <td className="whitespace-nowrap px-4 py-3.5">
                          <div className="font-heading text-xs font-bold text-text-primary">
                            {item.patientName}
                          </div>
                          <div className="text-[11px] text-text-muted">
                            {formatPatientGender(item.patientGender)} ·{" "}
                            {item.patientAge} tuổi
                          </div>
                        </td>

                        <td className="whitespace-nowrap px-4 py-3.5">
                          <Tooltip
                            content={
                              emergency
                                ? `Ưu tiên ${item.priorityLevel}: Cấp cứu`
                                : `Ưu tiên ${item.priorityLevel}: Khám theo số thứ tự`
                            }
                          >
                            <span
                              className={`inline-flex cursor-help items-center whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                                emergency
                                  ? "bg-critical text-surface"
                                  : "border border-info/30 bg-info-bg text-info"
                              }`}
                            >
                              {emergency ? "CẤP CỨU" : "NGOẠI TRÚ"}
                            </span>
                          </Tooltip>
                        </td>

                        <td className="px-4 py-3.5 text-xs text-text-secondary">
                          <span className="line-clamp-1">
                            {departmentLabel}
                          </span>
                        </td>

                        <td className="whitespace-nowrap px-4 py-3.5 font-mono text-xs text-text-muted">
                          {formatWaitSince(item.createdAt)}
                        </td>

                        <td className="whitespace-nowrap px-4 py-3.5">
                          <span className="inline-flex items-center whitespace-nowrap rounded-full bg-warning-bg px-2 py-0.5 text-[11px] font-semibold text-warning">
                            {item.status === "WAITING"
                              ? "Đang chờ"
                              : item.status}
                          </span>
                        </td>

                        <td className="whitespace-nowrap px-4 py-3.5 text-right">
                          <Button
                            type="button"
                            variant="ghost"
                            onClick={() => setSelectedEncounter(item)}
                            className="border border-border-subtle !px-2.5 !py-1 !text-xs"
                          >
                            Chi tiết
                          </Button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          <Pagination
            currentPage={safePage}
            totalPages={totalPages}
            totalItems={filteredQueue.length}
            pageSize={pageSize}
            onPageChange={setPage}
            onPageSizeChange={(next) => {
              setPageSize(next);
              setPage(1);
            }}
            pageSizeOptions={[5, 10, 20, 50]}
            itemLabel="lượt chờ"
          />
        </section>
      </main>

      {/* Floating Success Toast */}
      {success && (
        <div
          role="status"
          className="animate-fade-in fixed bottom-5 right-5 z-[var(--z-sse-alert)] flex items-center gap-3 rounded-2xl border border-normal/30 bg-surface px-5 py-3.5 text-sm font-semibold text-normal shadow-clinical-xl"
        >
          <CheckCircle2 className="h-5 w-5 shrink-0 text-normal" />
          <p className="text-xs font-medium text-text-primary">{success}</p>
          <button
            type="button"
            onClick={() => setSuccess("")}
            className="ml-2 cursor-pointer text-text-muted hover:text-text-primary"
            aria-label="Đóng thông báo"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Encounter Details Modal */}
      {selectedEncounter && (
        <Modal
          titleId="queue-detail-title"
          widthClass="max-w-md"
          onClose={() => setSelectedEncounter(null)}
        >
          <div className="flex items-start justify-between border-b border-border-subtle p-5">
            <div>
              <h2
                id="queue-detail-title"
                className="font-display text-lg font-bold text-text-primary"
              >
                Chi Tiết Phiếu Tiếp Nhận
              </h2>
              <p className="mt-1 font-mono text-xs text-text-muted">
                Phiếu {selectedEncounter.encounterId} · Bệnh nhân{" "}
                {selectedEncounter.patientId}
              </p>
            </div>
            <button
              type="button"
              aria-label="Đóng chi tiết"
              onClick={() => setSelectedEncounter(null)}
              className="cursor-pointer rounded-lg p-1.5 text-text-muted hover:bg-subsurface"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="space-y-3 p-5 text-xs text-text-secondary">
            <div className="flex justify-between border-b border-border-subtle/60 pb-2">
              <span className="text-text-muted">Họ và tên:</span>
              <span className="font-bold text-text-primary">
                {selectedEncounter.patientName} (
                {formatPatientGender(selectedEncounter.patientGender)} ·{" "}
                {selectedEncounter.patientAge} tuổi)
              </span>
            </div>
            <div className="flex justify-between border-b border-border-subtle/60 pb-2">
              <span className="text-text-muted">Số thứ tự:</span>
              <span className="font-mono font-bold text-brand-deep">
                #{String(selectedEncounter.queueNumber).padStart(2, "0")} ·
                Ngày {selectedEncounter.queueDate}
              </span>
            </div>
            <div className="flex justify-between border-b border-border-subtle/60 pb-2">
              <span className="text-text-muted">Phân loại tuyến khám:</span>
              <span className="font-semibold text-brand-deep">
                {isEmergencyQueueItem(selectedEncounter)
                  ? `Cấp cứu (Ưu tiên ${selectedEncounter.priorityLevel})`
                  : `Khám thường (Ưu tiên ${selectedEncounter.priorityLevel})`}
              </span>
            </div>
            <div className="flex justify-between border-b border-border-subtle/60 pb-2">
              <span className="text-text-muted">Khoa tiếp nhận:</span>
              <span className="font-medium text-text-primary">
                {formatDepartmentLabel(selectedEncounter.departmentCode)}
              </span>
            </div>
            <div className="flex justify-between border-b border-border-subtle/60 pb-2">
              <span className="text-text-muted">Lý do đến khám:</span>
              <span className="max-w-xs text-right font-medium text-text-primary">
                {selectedEncounter.chiefComplaint}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-text-muted">Thời gian chờ:</span>
              <span className="font-mono text-text-primary">
                {formatWaitSince(selectedEncounter.createdAt)}
              </span>
            </div>
          </div>
          <div className="border-t border-border-subtle bg-canvas p-4 text-right">
            <Button
              type="button"
              onClick={() => setSelectedEncounter(null)}
              className="!text-xs"
            >
              Đóng
            </Button>
          </div>
        </Modal>
      )}
    </div>
  );
}
