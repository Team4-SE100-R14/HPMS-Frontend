import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import DoctorEncounterHeader, {
  type EncounterHeaderPatient,
} from "@/components/doctor/DoctorEncounterHeader";
import type { AuthUser } from "@/components/layout/TopNav";
import Button from "@/components/ui/Button";
import {
  AlertTriangle,
  FileText,
  Info,
  Lock,
  Search,
  Shield,
  ShieldCheck,
} from "@/components/ui/Icon";
import Modal from "@/components/ui/Modal";
import { TextArea, TextInput } from "@/components/ui/TextInput";
import Tooltip from "@/components/ui/Tooltip";
import { useToast } from "@/components/ui/useToast";
import {
  countSearchAlphaNumeric,
  createIdempotencyKey,
  encounterService,
  formatPatientGender,
  formatPrescriptionDateTime,
  getBlockingLineIndices,
  getDetailedErrorMessage,
  getFlaggedLineBadges,
  getUnverifiedWarnings,
  hasUnverifiedInteractions,
  isAbortError,
  MEDICATION_SEARCH_DEFAULT_LIMIT,
  MEDICATION_SEARCH_MIN_LENGTH,
  PRESCRIPTION_INSTRUCTIONS_MAX,
  PRESCRIPTION_MAX_LINES,
  prescriptionService,
  REPLACEMENT_REASON_MAX_LENGTH,
  REPLACEMENT_REASON_MIN_LENGTH,
  SAFETY_JUSTIFICATION_MAX_LENGTH,
  SAFETY_JUSTIFICATION_MIN_LENGTH,
  validatePrescriptionLineInput,
  WARNING_TYPE_ALLERGY,
  WARNING_TYPE_INTERACTION,
  type FlaggedLineBadge,
} from "@/services";
import type {
  ExaminationHealthRecordResponse,
  ExaminationResponse,
  MyEncounterResponse,
} from "@/types/consultation";
import type {
  MedicationSuggestionResponse,
  PrescriptionLineRequest,
  PrescriptionLineResponse,
  PrescriptionMedicationSummary,
  PrescriptionResponse,
  PrescriptionWorkspaceResponse,
  SafetyCheckResponse,
} from "@/types/prescription";
import PrescriptionPrintSheet from "./PrescriptionPrintSheet";

interface DraftLine {
  localKey: string;
  detailId: string | null;
  medication: PrescriptionMedicationSummary;
  quantity: number;
  dosageInstructions: string;
  administrationRoute: string;
  usageFrequency: string;
  durationDays: number;
}

interface LineFormState {
  quantity: string;
  dosageInstructions: string;
  administrationRoute: string;
  usageFrequency: string;
  durationDays: string;
}

type ModalKind =
  | "delete"
  | "cancel"
  | "block"
  | "warning"
  | "lock"
  | "replacement"
  | null;

const EMPTY_LINE_FORM: LineFormState = {
  quantity: "",
  dosageInstructions: "",
  administrationRoute: "",
  usageFrequency: "",
  durationDays: "",
};

const EMPTY_HEADER_PATIENT: EncounterHeaderPatient = {
  id: "—",
  name: "Chưa chọn bệnh nhân",
  age: 0,
  gender: "—",
};

function toMedicationSummary(
  suggestion: MedicationSuggestionResponse,
): PrescriptionMedicationSummary {
  return {
    medicationId: suggestion.medicationId,
    medicationCode: suggestion.medicationCode,
    commercialName: suggestion.commercialName,
    activeIngredient: suggestion.activeIngredient,
    dosageStrength: suggestion.dosageStrength,
    unitOfMeasure: suggestion.unitOfMeasure,
    dosageForm: suggestion.dosageForm,
  };
}

function buildDraftLines(
  lines: ReadonlyArray<PrescriptionLineResponse>,
): DraftLine[] {
  return lines.map((line, index) => ({
    localKey: line.detailId || `line-${index}-${line.medication?.medicationId ?? "unknown"}`,
    detailId: line.detailId || null,
    medication: line.medication ?? {
      medicationId: "",
      medicationCode: null,
      commercialName: "Thuốc không xác định",
      activeIngredient: "",
      dosageStrength: "",
      unitOfMeasure: "",
      dosageForm: null,
    },
    quantity: line.quantity,
    dosageInstructions: line.dosageInstructions,
    administrationRoute: line.administrationRoute,
    usageFrequency: line.usageFrequency,
    durationDays: line.durationDays,
  }));
}

function toLineRequests(lines: ReadonlyArray<DraftLine>): PrescriptionLineRequest[] {
  return lines.map((line) => ({
    detailId: line.detailId,
    medicationId: line.medication.medicationId,
    quantity: line.quantity,
    dosageInstructions: line.dosageInstructions,
    administrationRoute: line.administrationRoute,
    usageFrequency: line.usageFrequency,
    durationDays: line.durationDays,
  }));
}

function toPrintableResponse(
  base: PrescriptionResponse | null,
  lines: ReadonlyArray<DraftLine>,
  instructions: string,
  user: AuthUser,
): PrescriptionResponse {
  return {
    prescriptionId: base?.prescriptionId ?? "CHƯA LƯU",
    prescriptionCode: base?.prescriptionCode ?? "CHƯA CẤP MÃ",
    status: base?.status ?? "DRAFT",
    prescribedAt: base?.prescribedAt ?? new Date().toISOString(),
    doctor: base?.doctor ?? { staffId: user.id, fullName: user.name },
    doctorInstructions: instructions.trim() || null,
    replacesPrescriptionId: base?.replacesPrescriptionId ?? null,
    replacementReason: base?.replacementReason ?? null,
    lines: lines.map((line) => ({
      detailId: line.detailId ?? line.localKey,
      medication: line.medication,
      quantity: line.quantity,
      dosageInstructions: line.dosageInstructions,
      administrationRoute: line.administrationRoute,
      usageFrequency: line.usageFrequency,
      durationDays: line.durationDays,
    })),
  };
}

function FieldLabel({
  children,
  required = false,
}: {
  children: React.ReactNode;
  required?: boolean;
}) {
  return (
    <span className="mb-1.5 block text-sm font-semibold text-text-secondary">
      {children}
      {required && <span className="text-critical"> *</span>}
    </span>
  );
}

function StatusBadge({
  status,
  unsaved,
}: {
  status: "DRAFT" | "LOCKED" | "CANCELLED";
  unsaved: boolean;
}) {
  if (status === "LOCKED") {
    return (
      <Tooltip content="Đơn thuốc đã khóa. Để chỉnh sửa, vui lòng tạo đơn thuốc thay thế.">
        <span className="inline-flex cursor-help items-center gap-1 rounded-full bg-normal-bg px-2.5 py-1 text-xs font-semibold text-normal">
          <Lock aria-hidden="true" strokeWidth={2} className="h-3.5 w-3.5" />
          Đã khóa
        </span>
      </Tooltip>
    );
  }
  if (status === "CANCELLED") {
    return (
      <span className="rounded-full bg-subsurface px-2.5 py-1 text-xs font-semibold text-text-muted line-through">
        Đã hủy
      </span>
    );
  }
  return (
    <Tooltip
      content={
        unsaved
          ? "Có thay đổi chưa lưu lên máy chủ."
          : "Đơn nháp đã đồng bộ trên máy chủ, chưa khóa."
      }
    >
      <span
        className={`cursor-help rounded-full px-2.5 py-1 text-xs font-semibold ${
          unsaved ? "bg-warning-bg text-warning" : "bg-info-bg text-info"
        }`}
      >
        {unsaved ? "Đang soạn (chưa lưu)" : "Đang soạn"}
      </span>
    </Tooltip>
  );
}

function ModalHeader({
  title,
  tone = "default",
}: {
  title: string;
  tone?: "default" | "danger";
}) {
  return (
    <div
      className={`flex items-center gap-3 border-b px-6 py-5 ${
        tone === "danger"
          ? "border-critical-border bg-critical-bg text-critical"
          : "border-border-subtle text-text-primary"
      }`}
    >
      <AlertTriangle aria-hidden="true" strokeWidth={1.75} className="h-6 w-6" />
      <div id="rx-modal-title" className="font-display text-lg font-semibold">
        {title}
      </div>
    </div>
  );
}

export function ModalActions({
  cancel,
  confirm,
  onCancel,
  onConfirm,
  danger = false,
  disabled = false,
  cancelDisabled = false,
}: {
  cancel: string;
  confirm: string;
  onCancel: () => void;
  onConfirm: () => void;
  danger?: boolean;
  disabled?: boolean;
  cancelDisabled?: boolean;
}) {
  return (
    <div className="flex justify-end gap-2 border-t border-border-subtle bg-canvas px-6 py-4">
      <Button variant="ghost" onClick={onCancel} disabled={cancelDisabled}>
        {cancel}
      </Button>
      <Button
        variant={danger ? "destructive" : "primary"}
        onClick={onConfirm}
        disabled={disabled}
      >
        {confirm}
      </Button>
    </div>
  );
}

function severityBadgeClass(severity?: string | null): string {
  const upper = severity?.toUpperCase() ?? "";
  if (upper === "SEVERE" || upper === "ANAPHYLAXIS") {
    return "border-cpoe-block-border bg-cpoe-block-bg text-cpoe-block";
  }
  if (upper === "MODERATE") {
    return "border-cpoe-moderate-border bg-cpoe-moderate-bg text-cpoe-moderate";
  }
  return "border-cpoe-minor-border bg-cpoe-minor-bg text-cpoe-minor";
}

function severityLabel(severity?: string | null): string {
  const upper = severity?.toUpperCase() ?? "";
  if (upper === "ANAPHYLAXIS") return "Sốc phản vệ";
  if (upper === "SEVERE") return "Nghiêm trọng";
  if (upper === "MODERATE") return "Trung bình";
  if (upper === "MILD") return "Nhẹ";
  return severity || "Lưu ý";
}

function formatInteractionSource(source?: string | null): string {
  if (!source) return "—";
  if (source.includes("rxcheck")) return "Dịch vụ tra cứu tương tác RxCheck";
  if (source.includes("internal")) return "Danh mục tương tác nội bộ";
  return source;
}

function formatSafetyDecision(decision?: string | null): string {
  if (decision === "ALLOW") return "Cho phép";
  if (decision === "WARNING") return "Cảnh báo (cần giải trình)";
  if (decision === "BLOCK") return "Chặn (chống chỉ định)";
  return decision || "—";
}

function formatCheckResult(result?: string | null): string {
  if (result === "PASSED") return "Đạt";
  if (result === "CONFLICT") return "Có xung đột";
  if (result === "UNVERIFIED") return "Chưa xác minh được";
  if (result === "SKIPPED") return "Không áp dụng";
  return result || "—";
}

export interface PrescriptionWorkspaceProps {
  user: AuthUser;
  onLogout: () => void;
  encounterId?: string | null;
  refreshTrigger?: number;
  onSelectEncounter?: (encounterId: string) => void;
  onOpenExam?: () => void;
  onBackToQueue?: () => void;
  embedded?: boolean;
  onDirtyChange?: (dirty: boolean) => void;
  onRegisterSaveDraft?: (handler: (() => Promise<boolean>) | null) => void;
}

export default function PrescriptionWorkspace({
  user,
  onLogout,
  encounterId: encounterIdProp = null,
  refreshTrigger = 0,
  onSelectEncounter,
  onOpenExam,
  onBackToQueue,
  embedded = false,
  onDirtyChange,
  onRegisterSaveDraft,
}: PrescriptionWorkspaceProps) {
  const [reloadNonce, setReloadNonce] = useState(0);
  const effectiveReloadNonce = reloadNonce + refreshTrigger;

  const [selectedEncounterId, setSelectedEncounterId] = useState<string | null>(
    null,
  );
  const [myEncounters, setMyEncounters] = useState<MyEncounterResponse[]>([]);
  const [autoEncounter, setAutoEncounter] = useState<{
    settledNonce: number;
    encounterId: string | null;
    error: string;
  }>({
    settledNonce: -1,
    encounterId: null,
    error: "",
  });

  const resolvedEncounterId =
    selectedEncounterId || encounterIdProp || autoEncounter.encounterId;
  const encounterLookupDone =
    Boolean(selectedEncounterId || encounterIdProp) ||
    autoEncounter.settledNonce === effectiveReloadNonce;
  const workspaceLoadKey = `${resolvedEncounterId ?? ""}:${effectiveReloadNonce}`;

  const [settledWorkspaceKey, setSettledWorkspaceKey] = useState("");
  const [workspaceLoadError, setWorkspaceLoadError] = useState("");
  const [workspace, setWorkspace] =
    useState<PrescriptionWorkspaceResponse | null>(null);
  const [examination, setExamination] = useState<ExaminationResponse | null>(
    null,
  );
  const [healthRecord, setHealthRecord] =
    useState<ExaminationHealthRecordResponse | null>(null);
  const [cancelledPrescription, setCancelledPrescription] =
    useState<PrescriptionResponse | null>(null);

  const [lines, setLines] = useState<DraftLine[]>([]);
  const [instructions, setInstructions] = useState("");
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);

  const [safetyCheck, setSafetyCheck] = useState<SafetyCheckResponse | null>(
    null,
  );
  const [safetyLoading, setSafetyLoading] = useState(false);
  const [safetyError, setSafetyError] = useState("");

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchState, setSearchState] = useState<{
    key: string;
    results: MedicationSuggestionResponse[];
    error: string;
  }>({
    key: "",
    results: [],
    error: "",
  });
  const [selectedDrug, setSelectedDrug] =
    useState<PrescriptionMedicationSummary | null>(null);
  const [editingIndex, setEditingIndex] = useState<number | null>(null);
  const [lineForm, setLineForm] = useState<LineFormState>(EMPTY_LINE_FORM);
  const [lineErrors, setLineErrors] = useState<Record<string, string>>({});

  const [modal, setModal] = useState<ModalKind>(null);
  const [modalError, setModalError] = useState("");
  const [drawerError, setDrawerError] = useState("");
  const [deleteIndex, setDeleteIndex] = useState<number | null>(null);
  const [clinicalReason, setClinicalReason] = useState("");
  const [replacementReason, setReplacementReason] = useState("");
  const [viewOriginal, setViewOriginal] = useState(false);

  const [busyAction, setBusyAction] = useState<
    "save" | "safety" | "lock" | "cancel" | "replace" | null
  >(null);
  const { show: showToast, clear: clearToast, node: toastNode } = useToast();
  const setNotice = useCallback(
    (msg: string) => {
      if (msg.trim()) {
        showToast(msg, "success");
      } else {
        clearToast();
      }
    },
    [clearToast, showToast],
  );
  const [inlineAlert, setInlineAlertState] = useState("");
  const setInlineAlert = useCallback(
    (msg: string) => {
      setInlineAlertState(msg);
      if (msg.trim()) {
        showToast(msg, "error");
      }
    },
    [showToast],
  );

  const nextLocalKeyRef = useRef(1);
  const createIdempotencyKeyRef = useRef<string | null>(null);
  const replaceIdempotencyKeyRef = useRef<string | null>(null);

  const loadingWorkspace =
    Boolean(resolvedEncounterId) && settledWorkspaceKey !== workspaceLoadKey;
  const loadError = !encounterIdProp && autoEncounter.error
    ? autoEncounter.error
    : resolvedEncounterId && settledWorkspaceKey === workspaceLoadKey
      ? workspaceLoadError
      : "";

  const activeSearchKey =
    drawerOpen &&
    editingIndex === null &&
    countSearchAlphaNumeric(searchQuery) >= MEDICATION_SEARCH_MIN_LENGTH
      ? searchQuery.trim()
      : "";
  const searchLoading =
    Boolean(activeSearchKey) && searchState.key !== activeSearchKey;
  const searchResults =
    activeSearchKey && searchState.key === activeSearchKey
      ? searchState.results
      : [];
  const searchError =
    activeSearchKey && searchState.key === activeSearchKey
      ? searchState.error
      : "";

  // Load the doctor's open encounters for the patient selector & fallback auto-selection.
  useEffect(() => {
    const controller = new AbortController();
    let active = true;

    encounterService
      .getMyEncounters({ signal: controller.signal })
      .then((encounters) => {
        if (!active) return;
        setMyEncounters(encounters);
        const activeEncounter =
          encounters.find((item) => item.status === "IN_PROGRESS") ??
          encounters[0] ??
          null;
        setAutoEncounter({
          settledNonce: effectiveReloadNonce,
          encounterId: activeEncounter?.encounterId ?? null,
          error: "",
        });
      })
      .catch((error) => {
        if (!active || isAbortError(error)) return;
        setMyEncounters([]);
        setAutoEncounter({
          settledNonce: effectiveReloadNonce,
          encounterId: null,
          error: getDetailedErrorMessage(
            error,
            "Không thể tải danh sách lượt khám đang mở của bạn.",
          ),
        });
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [effectiveReloadNonce]);

  const handleSwitchEncounter = (nextId: string) => {
    if (!nextId || nextId === resolvedEncounterId) return;
    setSelectedEncounterId(nextId);
    onSelectEncounter?.(nextId);
  };

  // Load workspace, patient examination, health record, and latest safety check for the encounter.
  useEffect(() => {
    if (!resolvedEncounterId) {
      return;
    }

    const controller = new AbortController();
    let active = true;

    Promise.all([
      prescriptionService.openWorkspace(resolvedEncounterId, {
        signal: controller.signal,
      }),
      encounterService
        .getExamination(resolvedEncounterId, { signal: controller.signal })
        .catch((err) => {
          if (isAbortError(err)) throw err;
          return null;
        }),
      encounterService
        .getExaminationHealthRecord(resolvedEncounterId, {
          signal: controller.signal,
        })
        .catch((err) => {
          if (isAbortError(err)) throw err;
          return null;
        }),
    ])
      .then(async ([ws, exam, record]) => {
        if (!active || controller.signal.aborted) return;

        setWorkspace(ws);
        setExamination(exam);
        setHealthRecord(record);
        setWorkspaceLoadError("");
        setInlineAlertState("");
        setSafetyError("");
        setCancelledPrescription(null);
        setViewOriginal(false);
        setSettledWorkspaceKey(workspaceLoadKey);

        const activeRx = ws.draft ?? ws.effective;
        setSafetyLoading(false);
        if (!activeRx) {
          setLines([]);
          setInstructions("");
          setHasUnsavedChanges(false);
          setSafetyCheck(null);
          setClinicalReason("");
          return;
        }

        setLines(buildDraftLines(activeRx.lines));
        setInstructions(activeRx.doctorInstructions ?? "");
        setHasUnsavedChanges(false);

        setSafetyLoading(true);
        try {
          const latestCheck =
            await prescriptionService.getLatestSafetyCheckOrNull(
              activeRx.prescriptionId,
              { signal: controller.signal },
            );
          if (active && !controller.signal.aborted) {
            setSafetyCheck(latestCheck);
            setClinicalReason(latestCheck?.clinicalJustification ?? "");
          }
        } catch (checkError) {
          if (active && !controller.signal.aborted && !isAbortError(checkError)) {
            setSafetyCheck(null);
            setSafetyError(
              getDetailedErrorMessage(
                checkError,
                "Không thể tải kết quả kiểm tra an toàn gần nhất.",
              ),
            );
          }
        } finally {
          if (active && !controller.signal.aborted) {
            setSafetyLoading(false);
          }
        }
      })
      .catch((error) => {
        if (!active || controller.signal.aborted || isAbortError(error)) return;
        setWorkspace(null);
        setSafetyLoading(false);
        setWorkspaceLoadError(
          getDetailedErrorMessage(
            error,
            "Không thể tải dữ liệu đơn thuốc cho lượt khám này.",
          ),
        );
        setSettledWorkspaceKey(workspaceLoadKey);
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [resolvedEncounterId, workspaceLoadKey]);

  // Debounced formulary search (`GET /v1/medications/search`).
  useEffect(() => {
    if (!activeSearchKey) {
      return;
    }

    const controller = new AbortController();
    let active = true;

    const timer = window.setTimeout(() => {
      prescriptionService
        .searchMedications(activeSearchKey, MEDICATION_SEARCH_DEFAULT_LIMIT, {
          signal: controller.signal,
        })
        .then((items) => {
          if (!active) return;
          setSearchState({
            key: activeSearchKey,
            results: items,
            error: "",
          });
        })
        .catch((error) => {
          if (!active || isAbortError(error)) return;
          setSearchState({
            key: activeSearchKey,
            results: [],
            error: getDetailedErrorMessage(
              error,
              "Không thể tìm kiếm danh mục thuốc.",
            ),
          });
        });
    }, 250);

    return () => {
      active = false;
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [activeSearchKey]);

  const displayedPrescription = useMemo<PrescriptionResponse | null>(() => {
    if (cancelledPrescription && !workspace?.draft && !workspace?.effective) {
      return cancelledPrescription;
    }
    return workspace?.draft ?? workspace?.effective ?? null;
  }, [cancelledPrescription, workspace]);

  const activeStatus: "DRAFT" | "LOCKED" | "CANCELLED" =
    displayedPrescription?.status ?? "DRAFT";

  const canEditDraft = Boolean(
    workspace?.canPrescribe &&
      activeStatus === "DRAFT" &&
      !cancelledPrescription,
  );

  const isLockedView = !canEditDraft;

  useEffect(() => {
    onDirtyChange?.(hasUnsavedChanges && canEditDraft);
  }, [canEditDraft, hasUnsavedChanges, onDirtyChange]);

  const headerPatient = useMemo<EncounterHeaderPatient>(() => {
    if (!examination?.patient) return EMPTY_HEADER_PATIENT;
    const allergiesText = healthRecord?.allergies?.length
      ? healthRecord.allergies
          .map((item) => `${item.activeIngredient} (${severityLabel(item.severity)})`)
          .join(", ")
      : null;
    return {
      id: examination.patient.patientId,
      name: examination.patient.fullName,
      age: examination.patient.age,
      gender: formatPatientGender(examination.patient.gender),
      allergy: allergiesText,
      citizenIdMasked: examination.patient.citizenIdMasked,
      phoneNumberMasked: examination.patient.phoneNumberMasked,
      healthInsuranceNumber: examination.patient.healthInsuranceNumber,
      emergencyContactName: examination.patient.emergencyContactName,
      emergencyContactPhoneMasked:
        examination.patient.emergencyContactPhoneMasked,
    };
  }, [examination, healthRecord]);

  const diagnosisText = useMemo(() => {
    const primary =
      examination?.finalDiagnosis ?? examination?.preliminaryDiagnosis;
    if (!primary) return null;
    const secondaries = examination?.finalDiagnosis
      ? (examination.secondaryFinalDiagnoses ?? [])
      : (examination?.secondaryPreliminaryDiagnoses ?? []);
    return [
      `${primary.icd10Code} - ${primary.diseaseName}`,
      ...secondaries.map((d) => `${d.icd10Code} - ${d.diseaseName}`),
    ].join("; ");
  }, [examination]);

  const blockingLineIndices = useMemo(
    () => getBlockingLineIndices(lines, safetyCheck),
    [lines, safetyCheck],
  );
  const lineBadges = useMemo<Map<number, FlaggedLineBadge>>(
    () => getFlaggedLineBadges(lines, safetyCheck),
    [lines, safetyCheck],
  );
  const unverifiedWarnings = useMemo(
    () => getUnverifiedWarnings(safetyCheck),
    [safetyCheck],
  );
  const hasUnverifiedDdi = useMemo(
    () => hasUnverifiedInteractions(safetyCheck),
    [safetyCheck],
  );

  const originalEffective = useMemo(
    () =>
      workspace?.effective &&
      displayedPrescription?.replacesPrescriptionId &&
      workspace.effective.prescriptionId ===
        displayedPrescription.replacesPrescriptionId
        ? workspace.effective
        : null,
    [displayedPrescription, workspace],
  );
  const isViewingOriginal = Boolean(viewOriginal && originalEffective);

  const safetyStale = Boolean(
    activeStatus === "DRAFT" && (hasUnsavedChanges || safetyCheck?.stale),
  );
  const hasValidJustification =
    clinicalReason.trim().length >= SAFETY_JUSTIFICATION_MIN_LENGTH;

  const canLockPrescription = Boolean(
    canEditDraft &&
      workspace?.draft &&
      lines.length > 0 &&
      !hasUnsavedChanges &&
      safetyCheck &&
      !safetyCheck.stale &&
      safetyCheck.systemDecision !== "BLOCK" &&
      (safetyCheck.systemDecision === "ALLOW" ||
        (safetyCheck.systemDecision === "WARNING" && safetyCheck.canProceed)),
  );

  const closeModal = () => {
    if (busyAction !== null) return;
    if (modal === "warning" && safetyCheck?.clinicalJustification) {
      setClinicalReason(safetyCheck.clinicalJustification);
    }
    setModalError("");
    setModal(null);
  };

  const markDraftEdited = () => {
    setHasUnsavedChanges(true);
    setCancelledPrescription(null);
    createIdempotencyKeyRef.current = null;
    setInlineAlert("");
  };

  const resetDrawer = () => {
    setDrawerOpen(false);
    setSelectedDrug(null);
    setEditingIndex(null);
    setSearchQuery("");
    setSearchState({ key: "", results: [], error: "" });
    setLineForm(EMPTY_LINE_FORM);
    setLineErrors({});
    setDrawerError("");
  };

  const handleSelectSuggestion = (drug: MedicationSuggestionResponse) => {
    setSelectedDrug(toMedicationSummary(drug));
    setLineForm({
      quantity: "10",
      dosageInstructions: "",
      administrationRoute: drug.administrationRoute || "Đường uống",
      usageFrequency: "",
      durationDays: "5",
    });
    setLineErrors({});
    setDrawerError("");
  };

  const handleSubmitLine = () => {
    if (busyAction !== null) return;
    if (!selectedDrug) return;
    if (editingIndex === null && lines.length >= PRESCRIPTION_MAX_LINES) {
      const msg = `Một đơn thuốc có tối đa ${PRESCRIPTION_MAX_LINES} dòng thuốc.`;
      setDrawerError(msg);
      setInlineAlert(msg);
      return;
    }

    const existingDetailId =
      editingIndex !== null ? lines[editingIndex]?.detailId ?? null : null;

    const validation = validatePrescriptionLineInput({
      detailId: existingDetailId,
      medicationId: selectedDrug.medicationId,
      quantity: lineForm.quantity,
      dosageInstructions: lineForm.dosageInstructions,
      administrationRoute: lineForm.administrationRoute,
      usageFrequency: lineForm.usageFrequency,
      durationDays: lineForm.durationDays,
    });

    if (!validation.payload) {
      setLineErrors(validation.errors);
      const firstLineError = Object.values(validation.errors).find(Boolean);
      if (firstLineError) {
        showToast(firstLineError, "error");
      }
      return;
    }

    const nextLine: DraftLine = {
      localKey:
        editingIndex !== null
          ? lines[editingIndex].localKey
          : `local-${nextLocalKeyRef.current++}`,
      detailId: existingDetailId,
      medication: selectedDrug,
      quantity: validation.payload.quantity,
      dosageInstructions: validation.payload.dosageInstructions,
      administrationRoute: validation.payload.administrationRoute,
      usageFrequency: validation.payload.usageFrequency,
      durationDays: validation.payload.durationDays,
    };

    const drugName = selectedDrug.commercialName;
    const isEdit = editingIndex !== null;

    setLines((prev) =>
      isEdit
        ? prev.map((item, idx) => (idx === editingIndex ? nextLine : item))
        : [...prev, nextLine],
    );
    markDraftEdited();
    resetDrawer();
    setNotice(
      isEdit
        ? `Đã cập nhật ${drugName} trong đơn nháp.`
        : `Đã thêm ${drugName} vào đơn nháp.`,
    );
  };

  const handleEditLine = (index: number) => {
    if (!canEditDraft || busyAction !== null) return;
    const line = lines[index];
    if (!line) return;
    setSelectedDrug(line.medication);
    setEditingIndex(index);
    setLineForm({
      quantity: String(line.quantity),
      dosageInstructions: line.dosageInstructions,
      administrationRoute: line.administrationRoute,
      usageFrequency: line.usageFrequency,
      durationDays: String(line.durationDays),
    });
    setLineErrors({});
    setDrawerError("");
    setDrawerOpen(true);
  };

  const handleRemoveLine = (index: number) => {
    if (busyAction !== null) return;
    setLines((prev) => prev.filter((_, idx) => idx !== index));
    markDraftEdited();
    setModalError("");
    setModal(null);
    setDeleteIndex(null);
  };

  const saveDraftInternal = useCallback(
    async (quiet = false): Promise<PrescriptionResponse | null> => {
      if (!resolvedEncounterId || !canEditDraft) return null;
      if (lines.length === 0) {
        setInlineAlert("Cần thêm ít nhất một dòng thuốc trước khi lưu đơn nháp.");
        return null;
      }

      setBusyAction("save");
      setInlineAlert("");

      const payload = {
        doctorInstructions: instructions.trim() || null,
        lines: toLineRequests(lines),
      };

      try {
        let saved: PrescriptionResponse;
        if (workspace?.draft) {
          saved = await prescriptionService.saveDraft(
            workspace.draft.prescriptionId,
            payload,
          );
        } else {
          const key =
            createIdempotencyKeyRef.current ??
            createIdempotencyKey("rx-create");
          createIdempotencyKeyRef.current = key;
          saved = await prescriptionService.createDraft(
            resolvedEncounterId,
            payload,
            key,
          );
        }

        createIdempotencyKeyRef.current = null;
        setWorkspace((prev) =>
          prev
            ? { ...prev, draft: saved }
            : {
                encounterId: resolvedEncounterId,
                canPrescribe: true,
                draft: saved,
                effective: null,
              },
        );
        setLines(buildDraftLines(saved.lines));
        setInstructions(saved.doctorInstructions ?? "");
        setHasUnsavedChanges(false);

        try {
          const latestCheck =
            await prescriptionService.getLatestSafetyCheckOrNull(
              saved.prescriptionId,
            );
          setSafetyCheck(latestCheck);
        } catch {
          setSafetyCheck((prev) => (prev ? { ...prev, stale: true } : null));
        }

        if (!quiet) {
          setNotice(`Đã lưu đơn nháp ${saved.prescriptionCode}`);
        }
        return saved;
      } catch (error) {
        setInlineAlert(
          getDetailedErrorMessage(error, "Không thể lưu đơn thuốc nháp."),
        );
        return null;
      } finally {
        setBusyAction(null);
      }
    },
    [canEditDraft, instructions, lines, resolvedEncounterId, setInlineAlert, setNotice, workspace],
  );

  useEffect(() => {
    if (!onRegisterSaveDraft) return;
    const handler = async () => {
      const saved = await saveDraftInternal(true);
      return saved !== null;
    };
    onRegisterSaveDraft(handler);
    return () => onRegisterSaveDraft(null);
  }, [onRegisterSaveDraft, saveDraftInternal]);

  const runSafetyCheck = async (justification?: string) => {
    if (!canEditDraft) return;
    if (lines.length === 0) {
      setInlineAlert(
        "Cần thêm ít nhất một dòng thuốc trước khi kiểm tra an toàn.",
      );
      return;
    }

    let activeDraft = workspace?.draft ?? null;
    if (!activeDraft || hasUnsavedChanges) {
      activeDraft = await saveDraftInternal(true);
      if (!activeDraft) return;
    }

    setBusyAction("safety");
    setSafetyLoading(true);
    setSafetyError("");
    setModalError("");
    setInlineAlert("");

    try {
      const trimmedReason = justification?.trim();
      const result = await prescriptionService.evaluateSafety(
        activeDraft.prescriptionId,
        trimmedReason ? { clinicalJustification: trimmedReason } : undefined,
      );
      setSafetyCheck(result);
      setClinicalReason(
        (prev) => result.clinicalJustification ?? trimmedReason ?? prev,
      );

      if (result.systemDecision === "BLOCK") {
        setModal("block");
      } else if (result.systemDecision === "WARNING" && !result.canProceed) {
        setModal("warning");
      } else {
        setModal(null);
        setNotice(
          hasUnverifiedInteractions(result)
            ? "Đã ghi nhận kiểm tra an toàn, nhưng không kiểm tra được tương tác thuốc qua dịch vụ RxCheck."
            : "Đã kiểm tra an toàn. Đơn thuốc sẵn sàng để ký khóa.",
        );
      }
    } catch (error) {
      const errorMessage = getDetailedErrorMessage(
        error,
        "Không thể thực hiện kiểm tra an toàn dùng thuốc. Vui lòng thử lại.",
      );
      setSafetyError(errorMessage);
      if (modal === "warning" || justification !== undefined) {
        setModalError(errorMessage);
      }
    } finally {
      setSafetyLoading(false);
      setBusyAction(null);
    }
  };

  const handleRemoveBlockingLines = () => {
    if (blockingLineIndices.size === 0) {
      setModal(null);
      return;
    }
    setLines((prev) =>
      prev.filter((_, idx) => !blockingLineIndices.has(idx)),
    );
    markDraftEdited();
    setModal(null);
    setNotice(
      "Đã gỡ các thuốc vi phạm khỏi đơn nháp. Vui lòng lưu nháp và kiểm tra an toàn lại.",
    );
  };

  const handleConfirmLock = async () => {
    const draftId = workspace?.draft?.prescriptionId;
    if (!draftId || !canLockPrescription) return;

    setBusyAction("lock");
    setInlineAlert("");

    try {
      const trimmedReason = clinicalReason.trim();
      const locked = await prescriptionService.lockPrescription(
        draftId,
        safetyCheck?.systemDecision === "WARNING" && trimmedReason
          ? { clinicalJustification: trimmedReason }
          : undefined,
      );

      setWorkspace((prev) =>
        prev
          ? { ...prev, draft: null, effective: locked }
          : {
              encounterId: resolvedEncounterId ?? "",
              canPrescribe: false,
              draft: null,
              effective: locked,
            },
      );
      setLines(buildDraftLines(locked.lines));
      setInstructions(locked.doctorInstructions ?? "");
      setHasUnsavedChanges(false);
      setModal(null);

      try {
        const refreshedCheck =
          await prescriptionService.getLatestSafetyCheckOrNull(
            locked.prescriptionId,
          );
        setSafetyCheck(refreshedCheck);
      } catch {
        // Keep current safetyCheck snapshot if read-back fails.
      }

      setNotice(
        `Đã ký và khóa đơn thuốc chính thức ${locked.prescriptionCode}.`,
      );
    } catch (error) {
      setModal(null);
      setInlineAlert(
        getDetailedErrorMessage(
          error,
          "Không thể khóa đơn thuốc. Vui lòng kiểm tra lại kết quả an toàn.",
        ),
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handleConfirmCancel = async () => {
    const draft = workspace?.draft ?? null;
    if (!draft) {
      // Unsaved local draft: discard changes and restore effective if any.
      setModal(null);
      setHasUnsavedChanges(false);
      createIdempotencyKeyRef.current = null;
      if (workspace?.effective) {
        setLines(buildDraftLines(workspace.effective.lines));
        setInstructions(workspace.effective.doctorInstructions ?? "");
        setNotice("Đã bỏ đơn nháp chưa lưu.");
      } else {
        setLines([]);
        setInstructions("");
        setSafetyCheck(null);
        setNotice("Đã xóa các dòng thuốc chưa lưu.");
      }
      return;
    }

    setBusyAction("cancel");
    setInlineAlert("");

    try {
      const cancelled = await prescriptionService.cancelDraft(
        draft.prescriptionId,
      );
      setModal(null);
      setHasUnsavedChanges(false);
      createIdempotencyKeyRef.current = null;

      if (workspace?.effective) {
        setReloadNonce((n) => n + 1);
        setNotice(
          `Đã hủy đơn nháp thay thế ${cancelled.prescriptionCode}. Đơn gốc tiếp tục có hiệu lực.`,
        );
      } else {
        setWorkspace((prev) => (prev ? { ...prev, draft: null } : prev));
        setCancelledPrescription(cancelled);
        setLines(buildDraftLines(cancelled.lines));
        setInstructions(cancelled.doctorInstructions ?? "");
        setNotice(`Đã hủy đơn thuốc nháp ${cancelled.prescriptionCode}.`);
      }
    } catch (error) {
      setModal(null);
      setInlineAlert(
        getDetailedErrorMessage(error, "Không thể hủy đơn thuốc nháp."),
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handleCreateReplacement = async () => {
    const effective = workspace?.effective;
    const reason = replacementReason.trim();
    if (
      !effective ||
      reason.length < REPLACEMENT_REASON_MIN_LENGTH ||
      reason.length > REPLACEMENT_REASON_MAX_LENGTH
    ) {
      return;
    }

    setBusyAction("replace");
    setModalError("");
    setInlineAlert("");

    try {
      const key =
        replaceIdempotencyKeyRef.current ??
        createIdempotencyKey("rx-replace");
      replaceIdempotencyKeyRef.current = key;

      const replacement = await prescriptionService.replacePrescription(
        effective.prescriptionId,
        { replacementReason: reason },
        key,
      );

      replaceIdempotencyKeyRef.current = null;
      setReplacementReason("");
      setModalError("");
      setModal(null);
      setViewOriginal(false);
      setWorkspace((prev) =>
        prev ? { ...prev, draft: replacement } : prev,
      );
      setLines(buildDraftLines(replacement.lines));
      setInstructions(replacement.doctorInstructions ?? "");
      setHasUnsavedChanges(false);
      setSafetyCheck(null);
      setClinicalReason("");
      setNotice(
        `Đã tạo đơn nháp thay thế ${replacement.prescriptionCode} cho đơn ${effective.prescriptionCode}.`,
      );
    } catch (error) {
      const errorMessage = getDetailedErrorMessage(
        error,
        "Không thể tạo đơn thuốc thay thế.",
      );
      setModalError(errorMessage);
      setInlineAlert(errorMessage);
    } finally {
      setBusyAction(null);
    }
  };

  const handleStartNewAfterCancel = () => {
    setCancelledPrescription(null);
    setLines([]);
    setInstructions("");
    setSafetyCheck(null);
    setClinicalReason("");
    setHasUnsavedChanges(false);
    setInlineAlert("");
  };

  const handlePrint = () => {
    if (typeof window !== "undefined" && typeof window.print === "function") {
      window.print();
    }
  };

  const printablePrescription = useMemo(
    () =>
      toPrintableResponse(
        displayedPrescription,
        lines,
        instructions,
        user,
      ),
    [displayedPrescription, instructions, lines, user],
  );

  // Empty state: no open encounter selected or found
  if (encounterLookupDone && !resolvedEncounterId && !loadError) {
    return (
      <div className={`${embedded ? "min-h-full" : "min-h-screen"} bg-canvas`}>
        <DoctorEncounterHeader
          user={user}
          onLogout={onLogout}
          status="Chưa chọn lượt khám"
          patient={EMPTY_HEADER_PATIENT}
          embedded={embedded}
        />
        <main className="mx-auto w-full max-w-4xl px-4 py-12 sm:px-6">
          <div className="rounded-xl border border-border-subtle bg-surface p-8 text-center shadow-sm">
            <FileText
              aria-hidden="true"
              className="mx-auto h-10 w-10 text-border-strong"
            />
            <h2 className="mt-3 font-display text-xl font-semibold text-text-primary">
              Chưa có lượt khám đang mở để kê đơn
            </h2>
            <p className="mt-2 text-sm text-text-muted">
              Hãy gọi một bệnh nhân từ hàng đợi khám hoặc mở một lượt khám đang
              thực hiện trước khi kê đơn thuốc điện tử.
            </p>
            <div className="mt-5 flex justify-center gap-3">
              {onBackToQueue && (
                <Button onClick={onBackToQueue}>Về hàng đợi phòng khám</Button>
              )}
              <Button
                variant="ghost"
                className="border border-border-subtle"
                onClick={() => setReloadNonce((n) => n + 1)}
              >
                Kiểm tra lại
              </Button>
            </div>
          </div>
        </main>
      </div>
    );
  }

  return (
    <>
      <div
        className={`${embedded ? "min-h-full" : "min-h-screen"} bg-canvas pb-28 print:hidden`}
      >
        <DoctorEncounterHeader
          user={user}
          onLogout={onLogout}
          patient={headerPatient}
          canUnmaskPii={
            examination?.status === "IN_PROGRESS" ||
            examination?.status === "AWAITING_LAB"
          }
          status={
            activeStatus === "LOCKED"
              ? "Đơn thuốc đã khóa"
              : activeStatus === "CANCELLED"
                ? "Đơn thuốc đã hủy"
                : workspace && !workspace.canPrescribe
                  ? "Lượt khám chỉ đọc"
                  : "Đang kê đơn"
          }
          embedded={embedded}
        />

        <main className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-6">
          {!embedded && (
            <div className="flex flex-wrap items-center gap-1 border-b border-border-subtle">
              <Button
                variant="ghost"
                className="rounded-b-none text-text-muted"
                onClick={onOpenExam}
              >
                Phiếu khám
              </Button>
              <Button className="rounded-b-none border-b-2 border-brand-primary bg-brand-surface text-brand-deep shadow-none">
                Kê đơn điện tử
              </Button>
              <Button
                variant="ghost"
                className="ml-auto rounded-b-none text-text-muted"
                onClick={onBackToQueue}
              >
                Quay lại hàng đợi
              </Button>
            </div>
          )}

          <div className="mb-6 mt-4 flex flex-wrap items-end justify-between gap-4">
            <div>
              <div className="text-xs font-medium text-brand-deep">
                Lượt khám {resolvedEncounterId ?? "—"}
              </div>
              <h1 className="mt-1 font-display text-3xl font-bold text-text-primary">
                Kê đơn: {headerPatient.name}
              </h1>
            </div>
            <div className="flex flex-wrap items-end gap-3">
              {myEncounters.length > 0 && (
                <label className="block min-w-64">
                  <span className="mb-1 block text-xs font-semibold text-text-secondary">
                    Chọn bệnh nhân / lượt khám đang mở ({myEncounters.length})
                  </span>
                  <select
                    aria-label="Chọn bệnh nhân đang khám để kê đơn"
                    value={resolvedEncounterId ?? ""}
                    onChange={(event) =>
                      handleSwitchEncounter(event.target.value)
                    }
                    className="w-full rounded-lg border border-border-strong bg-surface px-3 py-2 text-sm text-text-primary focus:border-brand-primary focus:outline-none focus:ring-2 focus:ring-brand-primary/20"
                  >
                    {resolvedEncounterId &&
                      !myEncounters.some(
                        (item) => item.encounterId === resolvedEncounterId,
                      ) && (
                        <option value={resolvedEncounterId}>
                          {headerPatient.name} ({resolvedEncounterId})
                        </option>
                      )}
                    {myEncounters.map((enc) => (
                      <option key={enc.encounterId} value={enc.encounterId}>
                        {enc.patient.fullName} ({enc.patient.patientId}) ·{" "}
                        {enc.encounterId}
                        {enc.status === "AWAITING_LAB"
                          ? " [Chờ CLS]"
                          : " [Đang khám]"}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              {(isViewingOriginal && originalEffective
                ? originalEffective.lines.length > 0
                : lines.length > 0) && (
                <Button
                  variant="ghost"
                  className="border border-border-subtle bg-surface"
                  onClick={handlePrint}
                >
                  In / Xuất đơn thuốc
                </Button>
              )}
            </div>
          </div>

          {(loadingWorkspace || !encounterLookupDone) && (
            <div className="rounded-xl border border-border-subtle bg-surface p-8 text-center text-sm text-text-muted">
              <div className="mx-auto mb-3 h-7 w-7 animate-spin rounded-full border-2 border-border-subtle border-t-brand-primary" />
              Đang tải thông tin đơn thuốc từ máy chủ...
            </div>
          )}

          {loadError && !loadingWorkspace && (
            <div
              role="alert"
              className="rounded-xl border border-critical-border bg-critical-bg p-6 text-sm text-critical"
            >
              <div className="font-semibold">{loadError}</div>
              <div className="mt-3 flex flex-wrap gap-2">
                <Button
                  variant="danger"
                  onClick={() => setReloadNonce((n) => n + 1)}
                >
                  Thử lại
                </Button>
                {onBackToQueue && (
                  <Button variant="ghost" onClick={onBackToQueue}>
                    Quay lại hàng đợi
                  </Button>
                )}
              </div>
            </div>
          )}

          {!loadingWorkspace && !loadError && encounterLookupDone && (
            isViewingOriginal && originalEffective ? (
              <OriginalPrescriptionView
                effective={originalEffective}
                onBack={() => setViewOriginal(false)}
              />
            ) : (
              <div className="grid gap-6 xl:grid-cols-3">
                <div className="min-w-0 space-y-6 xl:col-span-2">
                  <section className="rounded-xl border border-border-subtle bg-surface p-5 shadow-sm">
                    <div className="flex flex-wrap items-start justify-between gap-4">
                      <div>
                        <div className="text-xs font-semibold text-text-muted">
                          Thông tin đơn thuốc
                        </div>
                        <div className="mt-2 flex flex-wrap items-center gap-2">
                          <div className="font-display text-xl font-semibold text-text-primary">
                            {displayedPrescription?.prescriptionCode ||
                              "Chưa cấp mã"}
                          </div>
                          <StatusBadge
                            status={activeStatus}
                            unsaved={hasUnsavedChanges}
                          />
                          {displayedPrescription?.replacesPrescriptionId && (
                            <span className="rounded-full bg-warning-bg px-2.5 py-1 text-xs font-semibold text-warning">
                              Thay thế cho:{" "}
                              {displayedPrescription.replacesPrescriptionId}
                            </span>
                          )}
                          {activeStatus === "LOCKED" && (
                            <span className="rounded-full bg-normal-bg px-2.5 py-1 text-xs font-semibold text-normal">
                              Đơn hiệu lực
                            </span>
                          )}
                        </div>
                      </div>

                      {activeStatus === "LOCKED" &&
                        workspace?.effective &&
                        !workspace.draft &&
                        workspace.canPrescribe && (
                          <Button
                            onClick={() => {
                              setModalError("");
                              setModal("replacement");
                            }}
                            disabled={busyAction !== null}
                          >
                            Tạo đơn thay thế
                          </Button>
                        )}
                    </div>

                    <div className="mt-4 grid gap-3 text-sm sm:grid-cols-3">
                      <div>
                        <span className="text-text-muted">Mã đơn thuốc</span>
                        <div className="mt-1 font-mono font-semibold text-text-primary">
                          {displayedPrescription?.prescriptionCode || "—"}
                        </div>
                      </div>
                      <div>
                        <span className="text-text-muted">Ngày kê đơn</span>
                        <div className="mt-1 font-semibold text-text-primary">
                          {formatPrescriptionDateTime(
                            displayedPrescription?.prescribedAt,
                          )}
                        </div>
                      </div>
                      <div>
                        <span className="text-text-muted">Bác sĩ kê đơn</span>
                        <div className="mt-1 font-semibold text-text-primary">
                          {displayedPrescription?.doctor?.fullName || user.name}
                        </div>
                      </div>
                    </div>

                    {displayedPrescription?.replacesPrescriptionId && (
                      <div className="mt-4 rounded-lg border border-warning/30 bg-warning-bg p-3 text-sm text-warning">
                        Lý do thay thế:{" "}
                        {displayedPrescription.replacementReason || "—"}
                        {originalEffective && (
                          <>
                            {" · "}
                            <button
                              type="button"
                              className="cursor-pointer font-semibold underline"
                              onClick={() => setViewOriginal(true)}
                            >
                              Xem đơn gốc
                            </button>
                          </>
                        )}
                      </div>
                    )}

                    {workspace && !workspace.canPrescribe && (
                      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-warning/30 bg-warning-bg px-4 py-3 text-sm text-warning">
                        <div className="min-w-0 flex-1 leading-relaxed">
                          {examination?.status === "AWAITING_LAB" ? (
                            <>
                              <strong>Đang chờ kết quả CLS:</strong> Phiếu khám
                              đang tạm khóa kê đơn cho đến khi có đủ kết quả cận
                              lâm sàng và bác sĩ bấm{" "}
                              <strong>Xác nhận đã xem kết quả</strong>.
                            </>
                          ) : examination?.status === "COMPLETED" ||
                            examination?.status === "AUTO_LOCKED" ? (
                            <>
                              <strong>
                                Phiếu khám đã ký duyệt &amp; khóa bất biến:
                              </strong>{" "}
                              Không thể tạo hoặc sửa đơn thuốc sau khi đã hoàn
                              tất khám. Vui lòng kê và khóa đơn thuốc{" "}
                              <strong>trước khi</strong> bấm{" "}
                              <em>Ký duyệt &amp; Hoàn tất khám</em>.
                            </>
                          ) : (
                            <>
                              Lượt khám hiện không ở trạng thái{" "}
                              <strong>Đang khám</strong> nên chỉ được xem (không
                              thể chỉnh sửa hoặc tạo đơn thuốc).
                            </>
                          )}
                        </div>
                        <div className="flex shrink-0 flex-wrap gap-2">
                          {examination?.status === "AWAITING_LAB" &&
                            onOpenExam && (
                              <Button
                                size="sm"
                                variant="secondary"
                                onClick={onOpenExam}
                              >
                                Về phiếu khám xem CLS
                              </Button>
                            )}
                          {(examination?.status === "COMPLETED" ||
                            examination?.status === "AUTO_LOCKED") &&
                            onBackToQueue && (
                              <Button
                                size="sm"
                                variant="secondary"
                                onClick={onBackToQueue}
                              >
                                Về hàng đợi phòng khám
                              </Button>
                            )}
                        </div>
                      </div>
                    )}
                  </section>

                  <section className="overflow-hidden rounded-xl border border-border-subtle bg-surface shadow-sm">
                    <div className="flex items-center justify-between border-b border-border-subtle p-5">
                      <div>
                        <div className="font-display text-lg font-semibold text-text-primary">
                          Danh sách thuốc
                        </div>
                        <div className="text-xs text-text-muted">
                          {lines.length} dòng thuốc trong đơn
                        </div>
                      </div>
                      {canEditDraft && (
                        <Button
                          disabled={busyAction !== null}
                          onClick={() => {
                            setEditingIndex(null);
                            setSelectedDrug(null);
                            setLineForm(EMPTY_LINE_FORM);
                            setLineErrors({});
                            setDrawerError("");
                            setDrawerOpen(true);
                          }}
                        >
                          + Thêm thuốc
                        </Button>
                      )}
                    </div>

                    {lines.length === 0 ? (
                      <div className="p-10 text-center text-sm text-text-muted">
                        Chưa có thuốc nào. Hãy tìm thuốc từ danh mục bệnh viện và
                        thêm vào đơn.
                      </div>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full min-w-4xl text-left text-sm">
                          <thead className="border-b border-border-strong bg-subsurface text-xs text-text-secondary">
                            <tr>
                              {[
                                "STT",
                                "Tên thuốc / Hoạt chất",
                                "Số lượng",
                                "Liều lượng",
                                "Đường dùng",
                                "Cách dùng",
                                "Thời gian dùng",
                                ...(isLockedView ? [] : ["Thao tác"]),
                              ].map((heading) => (
                                <th
                                  key={heading}
                                  className="px-4 py-3 font-semibold"
                                >
                                  {heading}
                                </th>
                              ))}
                            </tr>
                          </thead>
                          <tbody>
                            {lines.map((line, index) => {
                              const badge = lineBadges.get(index);
                              const isBlocked =
                                badge?.type === "allergy-severe" ||
                                badge?.type === "ddi-severe";
                              const isWarning =
                                badge?.type === "allergy-warning" ||
                                badge?.type === "ddi-warning";
                              return (
                                <tr
                                  key={line.localKey}
                                  className={`border-t border-border-subtle ${
                                    isBlocked
                                      ? "border-l-4 border-l-critical bg-critical-bg/30"
                                      : isWarning
                                        ? "border-l-4 border-l-warning bg-warning-bg/20"
                                        : ""
                                  }`}
                                >
                                  <td className="px-4 py-4">{index + 1}</td>
                                  <td className="px-4 py-4">
                                    <div className="font-semibold text-text-primary">
                                      {line.medication.commercialName}
                                    </div>
                                    <div className="text-xs text-text-muted">
                                      {[
                                        line.medication.activeIngredient,
                                        line.medication.dosageStrength,
                                        line.medication.dosageForm,
                                      ]
                                        .filter(Boolean)
                                        .join(" · ")}
                                    </div>
                                    {badge && (
                                      <span
                                        className={`mt-1 inline-flex rounded-full px-2 py-0.5 text-xs font-semibold ${
                                          isBlocked
                                            ? "bg-critical-bg text-critical"
                                            : "bg-warning-bg text-warning"
                                        }`}
                                      >
                                        {badge.label}
                                      </span>
                                    )}
                                  </td>
                                  <td className="px-4 py-4 font-mono">
                                    {line.quantity}{" "}
                                    <span className="text-xs text-text-muted">
                                      {line.medication.unitOfMeasure}
                                    </span>
                                  </td>
                                  <td className="px-4 py-4">
                                    {line.dosageInstructions}
                                  </td>
                                  <td className="px-4 py-4">
                                    {line.administrationRoute}
                                  </td>
                                  <td className="max-w-52 px-4 py-4">
                                    {line.usageFrequency}
                                  </td>
                                  <td className="px-4 py-4">
                                    {line.durationDays} ngày
                                  </td>
                                  {!isLockedView && (
                                    <td className="px-4 py-4">
                                      <div className="flex gap-1">
                                        <Button
                                          variant="ghost"
                                          className="px-2"
                                          disabled={busyAction !== null}
                                          onClick={() => handleEditLine(index)}
                                        >
                                          Sửa
                                        </Button>
                                        <Button
                                          variant="danger"
                                          className="px-2"
                                          disabled={busyAction !== null}
                                          onClick={() => {
                                            setDeleteIndex(index);
                                            setModalError("");
                                            setModal("delete");
                                          }}
                                        >
                                          Xóa
                                        </Button>
                                      </div>
                                    </td>
                                  )}
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </section>

                  <section className="rounded-xl border border-border-subtle bg-surface p-5 shadow-sm">
                    <div className="mb-3 flex items-center justify-between">
                      <div className="font-display text-lg font-semibold text-text-primary">
                        Lời dặn của bác sĩ
                      </div>
                      <span className="text-xs text-text-muted">
                        {instructions.length}/{PRESCRIPTION_INSTRUCTIONS_MAX}
                      </span>
                    </div>
                    <TextArea
                      rows={4}
                      disabled={isLockedView || busyAction !== null}
                      maxLength={PRESCRIPTION_INSTRUCTIONS_MAX}
                      value={instructions}
                      onChange={(e) => {
                        setInstructions(e.target.value);
                        markDraftEdited();
                      }}
                      placeholder="Nhập lời dặn cho bệnh nhân (không bắt buộc)"
                    />
                  </section>

                  {inlineAlert && (
                    <div
                      role="alert"
                      className="rounded-lg border border-critical-border bg-critical-bg p-4 text-sm font-semibold text-critical"
                    >
                      {inlineAlert}
                    </div>
                  )}

                  {isLockedView && displayedPrescription && (
                    <div
                      className={`rounded-xl border border-border-strong border-l-4 p-4 text-sm font-semibold ${
                        activeStatus === "LOCKED"
                          ? "border-l-text-secondary bg-subsurface text-text-primary"
                          : activeStatus === "CANCELLED"
                            ? "border-l-border-strong bg-subsurface text-text-muted"
                            : "border-l-warning bg-warning-bg text-warning"
                      }`}
                    >
                      {activeStatus === "LOCKED"
                        ? "Đơn thuốc đã khóa - chỉ đọc"
                        : activeStatus === "CANCELLED"
                          ? "Đơn thuốc đã hủy - chỉ đọc"
                          : "Đơn thuốc nháp - chỉ đọc (lượt khám đã khóa)"}
                      {activeStatus === "CANCELLED" &&
                        workspace?.canPrescribe && (
                          <Button
                            className="ml-3"
                            onClick={handleStartNewAfterCancel}
                          >
                            Tạo đơn mới
                          </Button>
                        )}
                    </div>
                  )}

                  {displayedPrescription?.replacesPrescriptionId && (
                    <div className="rounded-xl border border-border-subtle bg-surface p-4">
                      <div className="text-sm font-semibold text-text-primary">
                        Lịch sử thay thế
                      </div>
                      <div className="mt-2 font-mono text-sm text-text-secondary">
                        {displayedPrescription.replacesPrescriptionId} →{" "}
                        {displayedPrescription.prescriptionCode} (
                        {activeStatus === "LOCKED" ? "Đã khóa" : "Đang soạn"})
                      </div>
                    </div>
                  )}
                </div>

                <SafetyPanel
                  loading={safetyLoading}
                  error={safetyError}
                  safetyCheck={safetyCheck}
                  stale={safetyStale}
                  hasUnverified={hasUnverifiedDdi}
                  unverifiedWarnings={unverifiedWarnings}
                  prescriptionStatus={activeStatus}
                  doctorName={displayedPrescription?.doctor?.fullName}
                  onRetry={() => void runSafetyCheck()}
                  canRetry={canEditDraft && lines.length > 0 && busyAction === null}
                  canJustify={canEditDraft && lines.length > 0 && busyAction === null}
                  onOpenJustification={() => {
                    setClinicalReason(safetyCheck?.clinicalJustification ?? "");
                    setModalError("");
                    setModal("warning");
                  }}
                />
              </div>
            )
          )}
        </main>

        {canEditDraft && !isViewingOriginal && !loadingWorkspace && !loadError && (
          <div
            className={`fixed inset-x-0 bottom-0 z-40 border-t border-border-subtle bg-surface/95 px-4 py-3 shadow-lg backdrop-blur sm:px-6 ${
              embedded ? "lg:left-60" : ""
            }`}
          >
            <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-xs font-medium text-text-muted">
                <Lock
                  aria-hidden="true"
                  strokeWidth={1.75}
                  className="h-4 w-4"
                />
                {canLockPrescription
                  ? hasUnverifiedDdi
                    ? "Đã ghi nhận kiểm tra (RxCheck chưa xác minh tương tác). Bạn có thể khóa đơn nếu đã tự kiểm tra lâm sàng."
                    : "Kiểm tra an toàn đã hoàn tất. Đơn sẵn sàng để ký khóa."
                  : safetyCheck?.systemDecision === "BLOCK" && !safetyStale
                    ? "Phát hiện chống chỉ định nghiêm trọng: phải gỡ hoặc đổi thuốc vi phạm trước khi khóa."
                    : safetyCheck?.systemDecision === "WARNING" &&
                        !safetyCheck.canProceed &&
                        !safetyStale
                      ? "Có cảnh báo lâm sàng: cần nhập lý do chuyên môn trước khi khóa đơn."
                      : "Cần lưu nháp và hoàn tất kiểm tra an toàn trước khi khóa đơn."}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <Button
                  variant="ghost"
                  disabled={
                    busyAction !== null ||
                    (!workspace?.draft && lines.length === 0)
                  }
                  onClick={() => {
                    setModalError("");
                    setModal("cancel");
                  }}
                >
                  Hủy đơn
                </Button>
                <Button
                  variant="ghost"
                  className="border border-border-subtle"
                  disabled={busyAction !== null || lines.length === 0}
                  onClick={() => void saveDraftInternal(false)}
                >
                  {busyAction === "save" ? "Đang lưu..." : "Lưu nháp"}
                </Button>
                <Button
                  variant="ghost"
                  className="border border-brand-primary bg-brand-surface text-brand-deep"
                  disabled={busyAction !== null || lines.length === 0}
                  onClick={() => void runSafetyCheck()}
                >
                  {busyAction === "safety"
                    ? "Đang kiểm tra..."
                    : "Kiểm tra an toàn"}
                </Button>
                <Button
                  variant="success"
                  disabled={!canLockPrescription || busyAction !== null}
                  title={
                    !canLockPrescription
                      ? "Hãy lưu nháp, chạy kiểm tra an toàn và xử lý hết cảnh báo trước khi khóa đơn"
                      : undefined
                  }
                  onClick={() => {
                    setModalError("");
                    setModal("lock");
                  }}
                >
                  {busyAction === "lock" ? "Đang khóa..." : "Khóa đơn"}
                </Button>
              </div>
            </div>
          </div>
        )}

        {drawerOpen && canEditDraft && (
          <MedicationDrawer
            editing={editingIndex !== null}
            searchQuery={searchQuery}
            onSearchQueryChange={(value) => {
              setSearchQuery(value);
              setSelectedDrug(null);
              setDrawerError("");
            }}
            searchLoading={searchLoading}
            searchError={searchError}
            searchResults={searchResults}
            selectedDrug={selectedDrug}
            onSelectDrug={handleSelectSuggestion}
            lineForm={lineForm}
            onLineFormChange={setLineForm}
            lineErrors={lineErrors}
            drawerError={drawerError}
            onClose={resetDrawer}
            onSubmit={handleSubmitLine}
          />
        )}

        {modal && (
          <Modal
            titleId="rx-modal-title"
            onClose={closeModal}
          >
            {modal === "delete" && (
              <>
                <ModalHeader title="Xóa thuốc này khỏi đơn nháp?" tone="danger" />
                <div className="p-6 text-sm text-text-secondary">
                  Dòng thuốc{" "}
                  <strong>
                    {deleteIndex !== null
                      ? lines[deleteIndex]?.medication.commercialName
                      : ""}
                  </strong>{" "}
                  sẽ được gỡ khỏi đơn đang soạn.
                </div>
                <ModalActions
                  cancel="Hủy"
                  confirm="Xóa"
                  danger
                  onCancel={closeModal}
                  onConfirm={() =>
                    deleteIndex !== null && handleRemoveLine(deleteIndex)
                  }
                />
              </>
            )}

            {modal === "cancel" && (
              <>
                <ModalHeader title="Hủy đơn thuốc đang soạn?" tone="danger" />
                <div className="p-6 text-sm text-text-secondary">
                  {workspace?.draft
                    ? "Đơn nháp sẽ chuyển sang trạng thái Đã hủy trên máy chủ và không thể tiếp tục chỉnh sửa."
                    : "Các dòng thuốc chưa lưu sẽ bị xóa khỏi màn hình."}
                </div>
                <ModalActions
                  cancel="Quay lại"
                  confirm={busyAction === "cancel" ? "Đang hủy..." : "Hủy đơn"}
                  danger
                  disabled={busyAction !== null}
                  onCancel={closeModal}
                  onConfirm={() => void handleConfirmCancel()}
                />
              </>
            )}

            {modal === "block" && safetyCheck && (
              <>
                <ModalHeader
                  title="Chống chỉ định nghiêm trọng"
                  tone="danger"
                />
                <div className="space-y-4 p-6 text-sm text-text-secondary">
                  {safetyCheck.allergyConflicts.length > 0 && (
                    <div className="space-y-2">
                      <div className="font-semibold text-critical">
                        Xung đột dị ứng thuốc:
                      </div>
                      {safetyCheck.allergyConflicts.map((item, idx) => (
                        <div
                          key={`${item.activeIngredient}-${idx}`}
                          className="rounded-lg border border-critical-border bg-critical-bg p-3 text-critical"
                        >
                          <div className="font-semibold">
                            {item.activeIngredient} ({severityLabel(item.severity)})
                          </div>
                          <div className="mt-1 text-xs">{item.explanation}</div>
                          {item.clinicalManifestation && (
                            <div className="mt-1 text-xs">
                              Biểu hiện: {item.clinicalManifestation}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}

                  {safetyCheck.ddiConflicts.filter(
                    (c) => c.severity.toUpperCase() === "SEVERE",
                  ).length > 0 && (
                    <div className="space-y-2">
                      <div className="font-semibold text-critical">
                        Tương tác thuốc nghiêm trọng:
                      </div>
                      {safetyCheck.ddiConflicts
                        .filter((c) => c.severity.toUpperCase() === "SEVERE")
                        .map((item, idx) => (
                          <div
                            key={`${item.ingredientA}-${item.ingredientB}-${idx}`}
                            className="rounded-lg border border-critical-border bg-critical-bg p-3 text-critical"
                          >
                            <div className="font-semibold">
                              {item.ingredientA} + {item.ingredientB}
                            </div>
                            <div className="mt-1 text-xs">
                              {item.description}
                            </div>
                          </div>
                        ))}
                    </div>
                  )}

                  <div className="font-semibold text-critical">
                    Bắt buộc gỡ hoặc thay thế thuốc vi phạm. Quy tắc an toàn này
                    không thể ghi đè.
                  </div>
                </div>
                <ModalActions
                  cancel="Đóng"
                  confirm="Xóa thuốc vi phạm"
                  danger
                  onCancel={closeModal}
                  onConfirm={handleRemoveBlockingLines}
                />
              </>
            )}

            {modal === "warning" && safetyCheck && (
              <>
                <ModalHeader title="Cảnh báo lâm sàng" />
                <div className="space-y-4 p-6">
                  {modalError && (
                    <div
                      role="alert"
                      className="rounded-lg border border-critical-border bg-critical-bg p-3 text-xs font-semibold text-critical"
                    >
                      {modalError}
                    </div>
                  )}
                  <div className="space-y-2 rounded-lg bg-warning-bg p-3 text-sm text-warning">
                    {safetyCheck.allergyConflicts.map((a, i) => (
                      <div key={`a-${i}`}>
                        • Dị ứng ({severityLabel(a.severity)}):{" "}
                        {a.activeIngredient}: {a.explanation}
                      </div>
                    ))}
                    {safetyCheck.ddiConflicts.map((d, i) => (
                      <div key={`d-${i}`}>
                        • Tương tác ({severityLabel(d.severity)}):{" "}
                        {d.ingredientA} + {d.ingredientB}: {d.description}
                      </div>
                    ))}
                  </div>
                  <label className="block">
                    <div className="flex justify-between">
                      <FieldLabel required>Lý do chuyên môn lâm sàng</FieldLabel>
                      <span className="text-xs text-text-muted">
                        {clinicalReason.length}/{SAFETY_JUSTIFICATION_MAX_LENGTH}
                      </span>
                    </div>
                    <TextArea
                      rows={4}
                      maxLength={SAFETY_JUSTIFICATION_MAX_LENGTH}
                      value={clinicalReason}
                      onChange={(e) => {
                        setClinicalReason(e.target.value);
                        setModalError("");
                      }}
                      placeholder="Nêu rõ cân nhắc lợi ích/nguy cơ và kế hoạch theo dõi..."
                    />
                    {clinicalReason.length > 0 &&
                      clinicalReason.trim().length <
                        SAFETY_JUSTIFICATION_MIN_LENGTH && (
                        <span className="mt-1 block text-xs text-critical">
                          Lý do chuyên môn phải có ít nhất{" "}
                          {SAFETY_JUSTIFICATION_MIN_LENGTH} ký tự.
                        </span>
                      )}
                    <span className="mt-2 block text-xs text-text-muted">
                      Lý do này sẽ được lưu vĩnh viễn cùng bản chụp kiểm tra an
                      toàn ({safetyCheck.checkId}).
                    </span>
                  </label>
                </div>
                <ModalActions
                  cancel="Quay lại"
                  confirm={
                    busyAction === "safety"
                      ? "Đang ghi nhận..."
                      : "Ghi nhận lý do"
                  }
                  disabled={!hasValidJustification || busyAction !== null}
                  cancelDisabled={busyAction !== null}
                  onCancel={closeModal}
                  onConfirm={() => void runSafetyCheck(clinicalReason)}
                />
              </>
            )}

            {modal === "lock" && (
              <>
                <ModalHeader title="Xác nhận ký & khóa đơn thuốc?" />
                <div className="space-y-3 p-6 text-sm text-text-secondary">
                  <p>
                    Đơn{" "}
                    <strong className="font-mono">
                      {workspace?.draft?.prescriptionCode}
                    </strong>{" "}
                    ({lines.length} dòng thuốc) sau khi khóa sẽ trở thành đơn
                    chính thức và không thể sửa hoặc hủy.
                  </p>
                  {hasUnverifiedDdi && (
                    <div className="rounded-lg border border-warning/40 bg-warning-bg p-3 text-xs text-warning">
                      Lưu ý: Dịch vụ RxCheck không phản hồi trong lần kiểm tra
                      vừa rồi. Hãy đảm bảo bạn đã tự đối chiếu các cặp hoạt chất
                      chưa xác minh trước khi ký.
                    </div>
                  )}
                  {safetyCheck?.systemDecision === "WARNING" &&
                    clinicalReason.trim() && (
                      <div className="rounded-lg bg-subsurface p-3 text-xs">
                        <strong>Lý do chuyên môn ghi nhận:</strong>{" "}
                        {clinicalReason.trim()}
                      </div>
                    )}
                </div>
                <ModalActions
                  cancel="Quay lại"
                  confirm={busyAction === "lock" ? "Đang khóa..." : "Khóa đơn"}
                  disabled={busyAction !== null}
                  cancelDisabled={busyAction !== null}
                  onCancel={closeModal}
                  onConfirm={() => void handleConfirmLock()}
                />
              </>
            )}

            {modal === "replacement" && (
              <>
                <ModalHeader title="Tạo đơn thuốc thay thế" />
                <div className="space-y-4 p-6">
                  {modalError && (
                    <div
                      role="alert"
                      className="rounded-lg border border-critical-border bg-critical-bg p-3 text-xs font-semibold text-critical"
                    >
                      {modalError}
                    </div>
                  )}
                  <label className="block">
                    <div className="flex justify-between">
                      <FieldLabel required>Lý do thay thế đơn thuốc</FieldLabel>
                      <span className="text-xs text-text-muted">
                        {replacementReason.length}/
                        {REPLACEMENT_REASON_MAX_LENGTH}
                      </span>
                    </div>
                    <TextArea
                      rows={4}
                      maxLength={REPLACEMENT_REASON_MAX_LENGTH}
                      value={replacementReason}
                      onChange={(e) => {
                        setReplacementReason(e.target.value);
                        replaceIdempotencyKeyRef.current = null;
                        setModalError("");
                      }}
                      placeholder="Nhập lý do thay thế đơn đã khóa (tối thiểu 5 ký tự)..."
                    />
                    {replacementReason.length > 0 &&
                      replacementReason.trim().length <
                        REPLACEMENT_REASON_MIN_LENGTH && (
                        <span className="mt-1 block text-xs text-critical">
                          Lý do thay thế phải có ít nhất{" "}
                          {REPLACEMENT_REASON_MIN_LENGTH} ký tự.
                        </span>
                      )}
                  </label>
                </div>
                <ModalActions
                  cancel="Hủy"
                  confirm={
                    busyAction === "replace"
                      ? "Đang tạo..."
                      : "Tạo đơn thay thế"
                  }
                  disabled={
                    replacementReason.trim().length <
                      REPLACEMENT_REASON_MIN_LENGTH || busyAction !== null
                  }
                  cancelDisabled={busyAction !== null}
                  onCancel={closeModal}
                  onConfirm={() => void handleCreateReplacement()}
                />
              </>
            )}
          </Modal>
        )}

        {toastNode}
      </div>

      {resolvedEncounterId &&
        (isViewingOriginal && originalEffective
          ? originalEffective.lines.length > 0
          : lines.length > 0) && (
          <PrescriptionPrintSheet
            prescription={
              isViewingOriginal && originalEffective
                ? originalEffective
                : printablePrescription
            }
            encounterId={resolvedEncounterId}
            patient={headerPatient}
            diagnosisText={diagnosisText}
            safetyCheck={isViewingOriginal ? null : safetyCheck}
            safetyStale={isViewingOriginal ? false : safetyStale}
          />
        )}
    </>
  );
}

function OriginalPrescriptionView({
  effective,
  onBack,
}: {
  effective: PrescriptionResponse;
  onBack: () => void;
}) {
  return (
    <div className="mt-5 space-y-4">
      <Button variant="ghost" onClick={onBack}>
        ← Quay lại đơn thay thế
      </Button>
      <div className="rounded-xl border border-border-subtle bg-surface p-6 shadow-sm">
        <div className="flex flex-wrap items-center gap-2">
          <div className="font-display text-xl font-semibold text-text-primary">
            Đơn gốc {effective.prescriptionCode}
          </div>
          <StatusBadge status={effective.status} unsaved={false} />
        </div>
        <p className="mt-2 text-xs text-text-muted">
          Ngày kê: {formatPrescriptionDateTime(effective.prescribedAt)} · Bác
          sĩ: {effective.doctor?.fullName || "—"}
        </p>
        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-border-strong bg-subsurface text-xs text-text-secondary">
              <tr>
                <th className="px-3 py-2 font-semibold">STT</th>
                <th className="px-3 py-2 font-semibold">Tên thuốc / Hoạt chất</th>
                <th className="px-3 py-2 font-semibold">SL</th>
                <th className="px-3 py-2 font-semibold">Liều &amp; Cách dùng</th>
                <th className="px-3 py-2 font-semibold">Thời gian</th>
              </tr>
            </thead>
            <tbody>
              {effective.lines.map((line, index) => (
                <tr key={line.detailId} className="border-t border-border-subtle">
                  <td className="px-3 py-2.5">{index + 1}</td>
                  <td className="px-3 py-2.5">
                    <div className="font-semibold text-text-primary">
                      {line.medication?.commercialName ?? "—"}
                    </div>
                    <div className="text-xs text-text-muted">
                      {line.medication?.activeIngredient} ·{" "}
                      {line.medication?.dosageStrength}
                    </div>
                  </td>
                  <td className="px-3 py-2.5 font-mono">
                    {line.quantity} {line.medication?.unitOfMeasure ?? ""}
                  </td>
                  <td className="px-3 py-2.5">
                    {line.dosageInstructions} · {line.administrationRoute} ·{" "}
                    {line.usageFrequency}
                  </td>
                  <td className="px-3 py-2.5">{line.durationDays} ngày</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {effective.doctorInstructions && (
          <p className="mt-4 text-sm text-text-secondary">
            <strong>Lời dặn:</strong> {effective.doctorInstructions}
          </p>
        )}
      </div>
    </div>
  );
}

export function SafetyPanel({
  loading,
  error,
  safetyCheck,
  stale,
  hasUnverified,
  unverifiedWarnings,
  prescriptionStatus,
  doctorName,
  onRetry,
  canRetry,
  canJustify = false,
  onOpenJustification,
}: {
  loading: boolean;
  error: string;
  safetyCheck: SafetyCheckResponse | null;
  stale: boolean;
  hasUnverified: boolean;
  unverifiedWarnings: ReadonlyArray<{
    warningType: string;
    severity: string;
    title: string;
    message: string;
  }>;
  prescriptionStatus: "DRAFT" | "LOCKED" | "CANCELLED";
  doctorName?: string | null;
  onRetry: () => void;
  canRetry: boolean;
  canJustify?: boolean;
  onOpenJustification?: () => void;
}) {
  const allergyWarningFallbacks = (safetyCheck?.warnings ?? []).filter(
    (warning) => warning.warningType === WARNING_TYPE_ALLERGY,
  );
  const ddiWarningFallbacks = (safetyCheck?.warnings ?? []).filter(
    (warning) => warning.warningType === WARNING_TYPE_INTERACTION,
  );

  return (
    <aside className="self-start rounded-xl border border-border-subtle bg-surface shadow-sm xl:sticky xl:top-20">
      <div className="flex items-center gap-3 border-b border-border-subtle p-5">
        <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-brand-surface text-brand-deep">
          <ShieldCheck
            aria-hidden="true"
            strokeWidth={1.75}
            className="h-5 w-5"
          />
        </div>
        <div>
          <div className="font-display font-semibold text-text-primary">
            An toàn kê đơn
          </div>
        </div>
      </div>

      <div className="space-y-4 p-5">
        {loading && (
          <div className="space-y-3 py-6">
            <div className="mx-auto h-7 w-7 animate-spin rounded-full border-2 border-border-subtle border-t-brand-primary" />
            <div className="text-center text-sm font-semibold text-text-secondary">
              Đang kiểm tra an toàn...
            </div>
            <div className="h-12 animate-pulse rounded-lg bg-subsurface" />
            <div className="h-20 animate-pulse rounded-lg bg-subsurface" />
          </div>
        )}

        {!loading && error && (
          <div
            role="alert"
            className="rounded-lg border border-critical-border bg-critical-bg p-4 text-sm text-critical"
          >
            <div className="font-semibold">{error}</div>
            {canRetry && (
              <Button variant="danger" className="mt-3" onClick={onRetry}>
                Thử lại
              </Button>
            )}
          </div>
        )}

        {!loading && !error && !safetyCheck && (
          <div className="py-10 text-center text-sm text-text-muted">
            <Shield
              aria-hidden="true"
              strokeWidth={1.75}
              className="mx-auto mb-3 h-10 w-10 text-border-strong"
            />
            <div className="font-semibold text-text-secondary">
              Chưa kiểm tra
            </div>
            <div className="mt-1">
              Kết quả sẽ xuất hiện sau khi chạy kiểm tra an toàn trước khi khóa
              đơn.
            </div>
          </div>
        )}

        {!loading && !error && safetyCheck && (
          <>
            {stale && (
              <div className="rounded-lg border border-warning/40 bg-warning-bg p-3 text-xs font-semibold text-warning">
                Đơn nháp đã thay đổi sau lần kiểm tra gần nhất. Vui lòng chạy
                lại kiểm tra an toàn trước khi khóa đơn.
              </div>
            )}

            {safetyCheck.systemDecision === "WARNING" &&
              !safetyCheck.canProceed &&
              !stale &&
              canJustify &&
              onOpenJustification && (
                <div className="rounded-lg border border-warning/40 bg-warning-bg p-3 text-xs text-warning">
                  <div className="font-semibold">
                    Cần nhập lý do chuyên môn để tiếp tục khóa đơn
                  </div>
                  <Button
                    variant="secondary"
                    size="sm"
                    className="mt-2"
                    onClick={onOpenJustification}
                  >
                    Nhập lý do chuyên môn
                  </Button>
                </div>
              )}

            <div>
              <div className="mb-2 text-sm font-semibold text-text-primary">
                Đối chiếu dị ứng
              </div>
              {safetyCheck.allergyCheckResult === "CONFLICT" ? (
                safetyCheck.allergyConflicts.length > 0 ? (
                  <div className="space-y-2">
                    {safetyCheck.allergyConflicts.map((item, idx) => (
                      <div
                        key={`${item.activeIngredient}-${idx}`}
                        className="rounded-lg border border-critical-border bg-critical-bg p-3 text-sm text-critical"
                      >
                        <div className="font-semibold">
                          Trùng hoạt chất dị ứng: {item.activeIngredient} (
                          {severityLabel(item.severity)})
                        </div>
                        <div className="mt-1 text-xs">{item.explanation}</div>
                        {item.clinicalManifestation && (
                          <div className="mt-1 text-xs">
                            Biểu hiện: {item.clinicalManifestation}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                ) : allergyWarningFallbacks.length > 0 ? (
                  <div className="space-y-2">
                    {allergyWarningFallbacks.map((item, idx) => (
                      <div
                        key={`${item.title}-${idx}`}
                        className="rounded-lg border border-critical-border bg-critical-bg p-3 text-sm text-critical"
                      >
                        <div className="font-semibold">
                          {item.title} ({severityLabel(item.severity)})
                        </div>
                        <div className="mt-1 text-xs">{item.message}</div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="rounded-lg border border-critical-border bg-critical-bg p-3 text-sm text-critical">
                    Phát hiện xung đột dị ứng trong bản chụp an toàn (chi tiết
                    không khả dụng trong bản ghi cũ).
                  </div>
                )
              ) : (
                <div className="rounded-lg bg-normal-bg p-3 text-sm text-normal">
                  Không phát hiện trùng tiền sử dị ứng.
                </div>
              )}
            </div>

            <div>
              <div className="mb-2 flex items-center justify-between gap-2">
                <div className="text-sm font-semibold text-text-primary">
                  Tương tác thuốc
                </div>
              </div>

              {hasUnverified && (
                <div
                  role="status"
                  className="mb-3 rounded-lg border border-warning/40 bg-warning-bg p-3 text-xs text-warning"
                >
                  <div className="font-semibold">
                    Không kiểm tra được tương tác thuốc với dịch vụ RxCheck
                  </div>
                  <p className="mt-1 leading-relaxed">
                    Dịch vụ tra cứu tương tác thuốc hiện tạm thời không thể xác
                    minh cặp hoạt chất này. Hệ thống không tự động kết luận an
                    toàn, vui lòng kiểm tra lâm sàng trước khi khóa đơn.
                  </p>
                  {unverifiedWarnings.length > 0 && (
                    <ul className="mt-2 space-y-1">
                      {unverifiedWarnings.map((item, idx) => (
                        <li key={`${item.title}-${idx}`} className="font-mono">
                          • {item.title}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}

              {safetyCheck.ddiConflicts.length > 0 ? (
                <div className="space-y-2">
                  {safetyCheck.ddiConflicts.map((item, idx) => (
                    <div
                      key={`${item.ingredientA}-${item.ingredientB}-${idx}`}
                      className={`rounded-lg border p-3 ${
                        item.severity.toUpperCase() === "SEVERE"
                          ? "border-cpoe-block-border/50 bg-cpoe-block-bg/40"
                          : item.severity.toUpperCase() === "MODERATE"
                            ? "border-cpoe-moderate-border/40 bg-cpoe-moderate-bg/40"
                            : "border-cpoe-minor-border/40 bg-cpoe-minor-bg/40"
                      }`}
                    >
                      <span
                        className={`inline-block rounded-full border px-2 py-0.5 text-xs font-semibold ${severityBadgeClass(
                          item.severity,
                        )}`}
                      >
                        {severityLabel(item.severity)}
                      </span>
                      <div className="mt-2 text-sm font-semibold text-text-primary">
                        {item.ingredientA} + {item.ingredientB}
                      </div>
                      <div className="mt-1 text-xs leading-relaxed text-text-muted">
                        {item.description}
                      </div>
                      {item.source && (
                        <div className="mt-1 text-[11px] text-text-secondary">
                          Nguồn: {formatInteractionSource(item.source)}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              ) : safetyCheck.ddiCheckResult === "CONFLICT" ? (
                ddiWarningFallbacks.length > 0 ? (
                  <div className="space-y-2">
                    {ddiWarningFallbacks.map((item, idx) => (
                      <div
                        key={`${item.title}-${idx}`}
                        className="rounded-lg border border-warning/40 bg-warning-bg p-3 text-sm text-warning"
                      >
                        <div className="font-semibold">
                          {item.title} ({severityLabel(item.severity)})
                        </div>
                        <div className="mt-1 text-xs">{item.message}</div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="rounded-lg border border-critical-border bg-critical-bg p-3 text-sm text-critical">
                    Phát hiện tương tác thuốc trong bản chụp an toàn (chi tiết
                    không khả dụng trong bản ghi cũ).
                  </div>
                )
              ) : !hasUnverified ? (
                <div className="rounded-lg bg-normal-bg p-3 text-sm text-normal">
                  Không phát hiện tương tác thuốc.
                </div>
              ) : null}

              {safetyCheck.interactionSource && (
                <div className="mt-2 text-xs text-text-muted">
                  Nguồn kiểm tra:{" "}
                  {formatInteractionSource(safetyCheck.interactionSource)}
                </div>
              )}
            </div>

            {safetyCheck.clinicalJustification && (
              <div className="rounded-lg border border-border-subtle bg-subsurface p-3 text-xs text-text-secondary">
                <strong>Lý do chuyên môn đã ghi nhận:</strong>{" "}
                {safetyCheck.clinicalJustification}
              </div>
            )}

            {prescriptionStatus === "LOCKED" && (
              <div className="rounded-lg border border-normal/20 bg-normal-bg p-4">
                <div className="font-semibold text-normal">
                  Kết quả kiểm tra an toàn ({safetyCheck.checkId})
                </div>
                <div className="mt-2 space-y-1 text-xs text-text-secondary">
                  <div>
                    Thời gian:{" "}
                    {formatPrescriptionDateTime(safetyCheck.evaluationDateTime)}
                  </div>
                  {doctorName && <div>Bác sĩ: {doctorName}</div>}
                  <div>
                    Quyết định: {formatSafetyDecision(safetyCheck.systemDecision)}
                  </div>
                  <div>
                    Dị ứng: {formatCheckResult(safetyCheck.allergyCheckResult)}
                  </div>
                  <div>
                    Tương tác: {formatCheckResult(safetyCheck.ddiCheckResult)}
                  </div>
                </div>
              </div>
            )}

            {safetyCheck.ddiConflicts.length === 0 &&
              safetyCheck.allergyConflicts.length === 0 &&
              hasUnverified && (
                <div className="flex items-start gap-2 rounded-lg bg-subsurface p-3 text-xs text-text-muted">
                  <Info
                    aria-hidden="true"
                    strokeWidth={1.75}
                    className="mt-0.5 h-4 w-4 shrink-0"
                  />
                  <span>
                    Các cặp hoạt chất chưa tra cứu được cần bác sĩ xác nhận thủ
                    công theo hướng dẫn chuyên môn.
                  </span>
                </div>
              )}
          </>
        )}
      </div>
    </aside>
  );
}

function MedicationDrawer({
  editing,
  searchQuery,
  onSearchQueryChange,
  searchLoading,
  searchError,
  searchResults,
  selectedDrug,
  onSelectDrug,
  lineForm,
  onLineFormChange,
  lineErrors,
  drawerError,
  onClose,
  onSubmit,
}: {
  editing: boolean;
  searchQuery: string;
  onSearchQueryChange: (value: string) => void;
  searchLoading: boolean;
  searchError: string;
  searchResults: ReadonlyArray<MedicationSuggestionResponse>;
  selectedDrug: PrescriptionMedicationSummary | null;
  onSelectDrug: (drug: MedicationSuggestionResponse) => void;
  lineForm: LineFormState;
  onLineFormChange: (next: LineFormState) => void;
  lineErrors: Record<string, string>;
  drawerError: string;
  onClose: () => void;
  onSubmit: () => void;
}) {
  const alphaNumCount = countSearchAlphaNumeric(searchQuery);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-40 bg-text-primary/30"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="rx-medication-drawer-title"
        className="ml-auto h-full w-full max-w-xl overflow-y-auto bg-surface p-6 shadow-2xl"
      >
        <div className="flex items-center justify-between">
          <div
            id="rx-medication-drawer-title"
            className="font-display text-xl font-semibold text-text-primary"
          >
            {editing ? "Sửa dòng thuốc" : "Thêm thuốc vào đơn"}
          </div>
          <Button variant="ghost" onClick={onClose}>
            Đóng
          </Button>
        </div>

        {drawerError && (
          <div
            role="alert"
            className="mt-4 rounded-lg border border-critical-border bg-critical-bg p-3 text-xs font-semibold text-critical"
          >
            {drawerError}
          </div>
        )}

        {!editing && (
          <div className="mt-6">
            <FieldLabel required>
              Tìm thuốc trong danh mục (tên thương mại, hoạt chất hoặc mã)
            </FieldLabel>
            <div className="relative">
              <Search
                aria-hidden="true"
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-text-muted"
              />
              <TextInput
                value={searchQuery}
                onChange={(e) => onSearchQueryChange(e.target.value)}
                placeholder="Ví dụ: Panadol, Paracetamol hoặc TH-0001"
                className="pl-9"
              />
            </div>
            <div className="mt-2 text-xs text-text-muted">
              {alphaNumCount < MEDICATION_SEARCH_MIN_LENGTH
                ? `Nhập tối thiểu ${MEDICATION_SEARCH_MIN_LENGTH} ký tự chữ hoặc số`
                : searchLoading
                  ? "Đang tìm thuốc trong danh mục..."
                  : `${searchResults.length} kết quả phù hợp`}
            </div>

            {searchError && (
              <div className="mt-2 rounded-lg border border-critical-border bg-critical-bg p-3 text-xs text-critical">
                {searchError}
              </div>
            )}

            {alphaNumCount >= MEDICATION_SEARCH_MIN_LENGTH &&
              !searchLoading &&
              !searchError && (
                <div className="mt-3 overflow-hidden rounded-lg border border-border-subtle">
                  {searchResults.length === 0 ? (
                    <div className="p-4 text-sm text-text-muted">
                      Không tìm thấy thuốc nào trong danh mục khớp với từ khóa.
                      Vui lòng kiểm tra chính tả hoặc hoạt chất.
                    </div>
                  ) : (
                    searchResults.map((drug) => (
                      <Button
                        key={drug.medicationId}
                        variant="ghost"
                        className="w-full rounded-none border-b border-border-subtle p-4 text-left last:border-0"
                        onClick={() => onSelectDrug(drug)}
                      >
                        <span className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-text-primary">
                            {drug.commercialName}
                          </span>
                          <span className="font-mono text-xs text-brand-deep">
                            {drug.medicationId}
                          </span>
                        </span>
                        <span className="mt-1 block text-xs font-normal text-text-muted">
                          {[
                            drug.activeIngredient,
                            drug.dosageForm,
                            drug.dosageStrength,
                            drug.unitOfMeasure,
                            drug.medicationCode,
                          ]
                            .filter(Boolean)
                            .join(" · ")}
                        </span>
                      </Button>
                    ))
                  )}
                </div>
              )}
          </div>
        )}

        {selectedDrug && (
          <div className="mt-6 space-y-4">
            <div className="rounded-lg border border-brand-primary/20 bg-brand-surface p-4">
              <div className="font-semibold text-brand-deep">
                {selectedDrug.commercialName}
              </div>
              <div className="mt-1 text-xs text-text-secondary">
                Hoạt chất dùng để kiểm tra an toàn
              </div>
              <div className="text-sm font-semibold text-text-primary">
                Hoạt chất chính: {selectedDrug.activeIngredient}
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block">
                <FieldLabel required>
                  Số lượng ({selectedDrug.unitOfMeasure || "đơn vị"})
                </FieldLabel>
                <TextInput
                  type="number"
                  min={1}
                  step={1}
                  value={lineForm.quantity}
                  onChange={(e) =>
                    onLineFormChange({ ...lineForm, quantity: e.target.value })
                  }
                />
                {lineErrors.quantity && (
                  <span className="mt-1 block text-xs text-critical">
                    {lineErrors.quantity}
                  </span>
                )}
              </label>

              <label className="block">
                <FieldLabel required>Liều lượng</FieldLabel>
                <TextInput
                  value={lineForm.dosageInstructions}
                  onChange={(e) =>
                    onLineFormChange({
                      ...lineForm,
                      dosageInstructions: e.target.value,
                    })
                  }
                  placeholder="Ví dụ: 1 viên/lần"
                />
                {lineErrors.dosageInstructions && (
                  <span className="mt-1 block text-xs text-critical">
                    {lineErrors.dosageInstructions}
                  </span>
                )}
              </label>

              <label className="block">
                <FieldLabel required>Đường dùng</FieldLabel>
                <TextInput
                  value={lineForm.administrationRoute}
                  onChange={(e) =>
                    onLineFormChange({
                      ...lineForm,
                      administrationRoute: e.target.value,
                    })
                  }
                  placeholder="Ví dụ: Đường uống"
                />
                {lineErrors.administrationRoute && (
                  <span className="mt-1 block text-xs text-critical">
                    {lineErrors.administrationRoute}
                  </span>
                )}
              </label>

              <label className="block">
                <FieldLabel required>Thời gian dùng (ngày)</FieldLabel>
                <TextInput
                  type="number"
                  min={1}
                  step={1}
                  value={lineForm.durationDays}
                  onChange={(e) =>
                    onLineFormChange({
                      ...lineForm,
                      durationDays: e.target.value,
                    })
                  }
                  placeholder="5"
                />
                {lineErrors.durationDays && (
                  <span className="mt-1 block text-xs text-critical">
                    {lineErrors.durationDays}
                  </span>
                )}
              </label>
            </div>

            <label className="block">
              <FieldLabel required>Cách dùng</FieldLabel>
              <TextArea
                rows={3}
                value={lineForm.usageFrequency}
                onChange={(e) =>
                  onLineFormChange({
                    ...lineForm,
                    usageFrequency: e.target.value,
                  })
                }
                placeholder="Ví dụ: Ngày 2 lần, sáng 1 viên tối 1 viên sau ăn"
              />
              {lineErrors.usageFrequency && (
                <span className="mt-1 block text-xs text-critical">
                  {lineErrors.usageFrequency}
                </span>
              )}
            </label>

            <div className="flex justify-end gap-2 pt-2">
              <Button variant="ghost" onClick={onClose}>
                Hủy
              </Button>
              <Button onClick={onSubmit}>
                {editing ? "Lưu thay đổi" : "Thêm vào đơn"}
              </Button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
