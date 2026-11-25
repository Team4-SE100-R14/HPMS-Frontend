import { useMemo, useState } from "react";
import Button from "@/components/ui/Button";
import {
  Activity,
  AlertTriangle,
  Building2,
  Check,
  Clock,
  Eye,
  FileText,
  Hospital,
  Search,
  ShieldCheck,
} from "@/components/ui/Icon";
import { TextInput } from "@/components/ui/TextInput";
import {
  readHistoricalEncounterAddenda,
  type AllergySeverity,
  type ClinicalPatient,
  type HistoricalEncounter,
  type MedicalHistoryStatus,
} from "@/utils/clinicalWorkflow";
import LongitudinalVitalsPanel from "./LongitudinalVitalsPanel";

type HealthTab = "history" | "encounters" | "admissions" | "vitals";

const SEVERITY_META: Record<
  AllergySeverity,
  { label: string; badgeClass: string }
> = {
  anaphylaxis: {
    label: "Sốc phản vệ",
    badgeClass: "bg-critical text-surface",
  },
  severe: {
    label: "Nặng",
    badgeClass: "bg-critical-bg text-critical border border-critical-border",
  },
  moderate: {
    label: "Trung bình",
    badgeClass: "bg-warning-bg text-warning",
  },
  mild: {
    label: "Nhẹ",
    badgeClass: "bg-info-bg text-info",
  },
};

const HISTORY_STATUS_META: Record<
  MedicalHistoryStatus,
  { label: string; badgeClass: string }
> = {
  active: { label: "Đang mắc", badgeClass: "bg-warning-bg text-warning" },
  past: { label: "Tiền sử", badgeClass: "bg-subsurface text-text-secondary" },
  treated: { label: "Đã điều trị", badgeClass: "bg-normal-bg text-normal" },
};

export default function PatientHealthRecordPanel({
  patient,
  historicalAddendaVersion,
  onOpenEncounter,
}: {
  patient: ClinicalPatient;
  historicalAddendaVersion: number;
  onOpenEncounter: (encounter: HistoricalEncounter) => void;
}) {
  const [activeTab, setActiveTab] = useState<HealthTab>("history");
  const [encounterQuery, setEncounterQuery] = useState("");

  const filteredEncounters = useMemo(() => {
    const keyword = encounterQuery.trim().toLowerCase();
    if (!keyword) return patient.pastEncounters;
    return patient.pastEncounters.filter(
      (item) =>
        item.encounterId.toLowerCase().includes(keyword) ||
        item.diagnosisCode.toLowerCase().includes(keyword) ||
        item.diagnosisName.toLowerCase().includes(keyword) ||
        item.doctor.toLowerCase().includes(keyword) ||
        item.chiefComplaint.toLowerCase().includes(keyword),
    );
  }, [encounterQuery, patient.pastEncounters]);

  const hasAllergy =
    patient.allergies.length > 0 || Boolean(patient.allergyAlert);

  const tabs: Array<{ key: HealthTab; label: string; count?: number }> = [
    {
      key: "history",
      label: "Tiền sử & Dị ứng",
      count: patient.medicalHistory.length,
    },
    {
      key: "encounters",
      label: "Lịch sử khám ngoại trú",
      count: patient.pastEncounters.length,
    },
    {
      key: "admissions",
      label: "Lịch sử nội trú",
      count: patient.pastAdmissions.length,
    },
    {
      key: "vitals",
      label: "Diễn tiến sinh hiệu (RPT-04)",
      count: patient.vitalHistory.length,
    },
  ];

  return (
    <div className="space-y-5" data-addenda-version={historicalAddendaVersion}>
      {hasAllergy ? (
        <div
          role="alert"
          className="rounded-xl border border-critical-border bg-critical-bg p-4 text-critical"
        >
          <div className="flex items-start gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-critical text-surface">
              <AlertTriangle aria-hidden="true" strokeWidth={1.75} className="h-5 w-5" />
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-bold">
                  Cảnh báo dị ứng thuốc ({patient.allergies.length || 1})
                </span>
                <span className="text-xs font-medium opacity-90">
                  Hệ thống tự động cảnh báo khi kê đơn chứa hoạt chất liên quan
                </span>
              </div>
              {patient.allergies.length > 0 ? (
                <div className="mt-2.5 grid gap-2 sm:grid-cols-2">
                  {patient.allergies.map((item) => {
                    const meta = SEVERITY_META[item.severity];
                    return (
                      <div
                        key={item.id}
                        className="rounded-lg border border-critical-border/60 bg-surface/90 p-3 text-text-primary"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-sm font-bold text-critical">
                            {item.agent}
                          </span>
                          <span
                            className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${meta.badgeClass}`}
                          >
                            {meta.label}
                          </span>
                        </div>
                        <div className="mt-1 text-xs text-text-secondary">
                          {item.reaction}
                        </div>
                        <div className="mt-1 font-mono text-[11px] text-text-muted">
                          Ghi nhận: {item.recordedAt}
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="mt-1 text-sm font-medium">
                  {patient.allergyAlert}
                </div>
              )}
            </div>
          </div>
        </div>
      ) : (
        <div className="flex items-center gap-3 rounded-xl border border-normal/20 bg-normal-bg p-4 text-normal">
          <Check aria-hidden="true" strokeWidth={1.75} className="h-5 w-5 shrink-0" />
          <span className="text-sm font-semibold">
            Chưa ghi nhận tiền sử dị ứng thuốc hoặc thực phẩm.
          </span>
        </div>
      )}

      <div className="flex flex-wrap gap-1 border-b border-border-subtle">
        {tabs.map((tab) => {
          const active = activeTab === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => setActiveTab(tab.key)}
              className={`inline-flex items-center gap-2 rounded-t-lg px-3.5 py-2.5 text-sm font-semibold transition-colors ${
                active
                  ? "border-b-2 border-brand-primary bg-brand-surface text-brand-deep"
                  : "text-text-muted hover:bg-subsurface hover:text-text-primary"
              }`}
            >
              <span>{tab.label}</span>
              {typeof tab.count === "number" && (
                <span
                  className={`rounded-full px-2 py-0.5 font-mono text-xs ${
                    active
                      ? "bg-brand-primary text-surface"
                      : "bg-subsurface text-text-secondary"
                  }`}
                >
                  {tab.count}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {activeTab === "history" && (
        <div className="space-y-3">
          <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wide text-text-muted">
            <span>Tiền sử bệnh lý mạn tính &amp; đã điều trị</span>
            <span className="inline-flex items-center gap-1 font-normal normal-case">
              <ShieldCheck aria-hidden="true" strokeWidth={1.75} className="h-3.5 w-3.5 text-brand-deep" />
              Dữ liệu đồng bộ từ HoSoSucKhoe
            </span>
          </div>
          {patient.medicalHistory.length ? (
            <ul className="divide-y divide-border-subtle rounded-xl border border-border-subtle bg-surface">
              {patient.medicalHistory.map((item) => {
                const statusMeta =
                  HISTORY_STATUS_META[item.status ?? "past"];
                return (
                  <li
                    key={`${item.period}-${item.condition}`}
                    className="flex flex-wrap items-start justify-between gap-3 p-4"
                  >
                    <div className="flex min-w-0 flex-1 gap-4">
                      <span className="w-24 shrink-0 font-mono text-xs font-semibold text-text-muted">
                        {item.period}
                      </span>
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-text-primary">
                          {item.condition}
                        </div>
                        <div className="mt-1 text-xs leading-relaxed text-text-muted">
                          {item.note}
                        </div>
                      </div>
                    </div>
                    <span
                      className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-semibold ${statusMeta.badgeClass}`}
                    >
                      {statusMeta.label}
                    </span>
                  </li>
                );
              })}
            </ul>
          ) : (
            <div className="rounded-xl border border-dashed border-border-subtle p-6 text-center text-sm text-text-muted">
              Chưa ghi nhận tiền sử bệnh lý trước đó.
            </div>
          )}
        </div>
      )}

      {activeTab === "encounters" && (
        <div className="space-y-4">
          {patient.pastEncounters.length > 0 && (
            <div className="relative max-w-md">
              <Search
                aria-hidden="true"
                strokeWidth={1.75}
                className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-text-muted"
              />
              <TextInput
                value={encounterQuery}
                onChange={(event) => setEncounterQuery(event.target.value)}
                className="pl-9"
                placeholder="Lọc theo mã phiếu, chẩn đoán ICD-10 hoặc bác sĩ..."
              />
            </div>
          )}

          {filteredEncounters.length ? (
            <div className="space-y-3">
              {filteredEncounters.map((encounter) => {
                const extraAddenda = readHistoricalEncounterAddenda(
                  encounter.encounterId,
                );
                const totalAddenda =
                  encounter.addenda.length + extraAddenda.length;
                return (
                  <div
                    key={encounter.encounterId}
                    className="flex flex-wrap items-start justify-between gap-4 rounded-xl border border-border-subtle bg-surface p-4 transition-colors hover:border-brand-primary/40"
                  >
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded bg-brand-surface px-2 py-0.5 font-mono text-xs font-bold text-brand-deep">
                          {encounter.encounterId}
                        </span>
                        <span className="inline-flex items-center gap-1 font-mono text-xs text-text-muted">
                          <Clock aria-hidden="true" strokeWidth={1.75} className="h-3.5 w-3.5" />
                          {encounter.date}
                        </span>
                        <span className="inline-flex items-center gap-1 text-xs text-text-secondary">
                          <Building2 aria-hidden="true" strokeWidth={1.75} className="h-3.5 w-3.5" />
                          {encounter.department}
                        </span>
                        {totalAddenda > 0 && (
                          <span className="rounded-full bg-info-bg px-2.5 py-0.5 text-xs font-semibold text-info">
                            {totalAddenda} phụ lục
                          </span>
                        )}
                      </div>
                      <div className="text-sm font-semibold text-text-primary">
                        {encounter.diagnosisCode} - {encounter.diagnosisName}
                      </div>
                      <div className="text-xs text-text-secondary">
                        <span className="font-medium text-text-muted">
                          Lý do khám:
                        </span>{" "}
                        {encounter.chiefComplaint}
                      </div>
                      <div className="text-xs text-text-muted">
                        Bác sĩ: {encounter.doctor} ·{" "}
                        {encounter.medications.length} thuốc đã kê
                      </div>
                    </div>
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => onOpenEncounter(encounter)}
                    >
                      <Eye aria-hidden="true" strokeWidth={1.75} className="h-4 w-4" />
                      Xem phiếu &amp; Phụ lục
                    </Button>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="rounded-xl border border-dashed border-border-subtle p-6 text-center text-sm text-text-muted">
              <FileText aria-hidden="true" strokeWidth={1.5} className="mx-auto mb-2 h-6 w-6 opacity-60" />
              {patient.pastEncounters.length
                ? "Không có phiếu khám lịch sử phù hợp từ khóa."
                : "Bệnh nhân chưa có lịch sử khám ngoại trú trước đây tại hệ thống."}
            </div>
          )}
        </div>
      )}

      {activeTab === "admissions" && (
        <div className="space-y-3">
          {patient.pastAdmissions.length ? (
            patient.pastAdmissions.map((adm) => (
              <div
                key={adm.recordId}
                className="rounded-xl border border-border-subtle bg-surface p-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1.5 rounded bg-brand-surface px-2.5 py-0.5 font-mono text-xs font-bold text-brand-deep">
                      <Hospital aria-hidden="true" strokeWidth={1.75} className="h-3.5 w-3.5" />
                      {adm.recordId}
                    </span>
                    <span className="text-sm font-semibold text-text-primary">
                      {adm.department}
                    </span>
                  </div>
                  <span className="rounded-full bg-normal-bg px-2.5 py-0.5 text-xs font-semibold text-normal">
                    Kết quả: {adm.outcome}
                  </span>
                </div>
                <div className="mt-2 font-mono text-xs text-text-muted">
                  Nhập viện: {adm.admitDate} → Xuất viện: {adm.dischargeDate} · BS điều trị: {adm.attendingDoctor}
                </div>
                <div className="mt-2.5 grid gap-2 text-xs sm:grid-cols-2">
                  <div className="rounded-lg bg-canvas p-2.5">
                    <span className="font-semibold text-text-muted">Chẩn đoán vào viện:</span>{" "}
                    <span className="text-text-primary">{adm.admitDiagnosis}</span>
                  </div>
                  <div className="rounded-lg bg-canvas p-2.5">
                    <span className="font-semibold text-text-muted">Chẩn đoán ra viện:</span>{" "}
                    <span className="font-semibold text-text-primary">{adm.dischargeDiagnosis}</span>
                  </div>
                </div>
                <p className="mt-2.5 text-xs leading-relaxed text-text-secondary">
                  {adm.summary}
                </p>
              </div>
            ))
          ) : (
            <div className="rounded-xl border border-dashed border-border-subtle p-6 text-center text-sm text-text-muted">
              <Activity aria-hidden="true" strokeWidth={1.5} className="mx-auto mb-2 h-6 w-6 opacity-60" />
              Chưa ghi nhận đợt điều trị nội trú nào trước đây.
            </div>
          )}
        </div>
      )}

      {activeTab === "vitals" && (
        <LongitudinalVitalsPanel
          points={patient.vitalHistory}
          patientName={patient.name}
        />
      )}
    </div>
  );
}

