import { useMemo, useState } from "react";
import Button from "@/components/ui/Button";
import {
  Check,
  Clock,
  FileImage,
  FlaskConical,
  Search,
  Sparkles,
  X,
  Zap,
} from "@/components/ui/Icon";
import Modal from "@/components/ui/Modal";
import { TextInput } from "@/components/ui/TextInput";
import type { ClinicalPatient } from "@/utils/clinicalWorkflow";
import {
  MAX_SERVICES_PER_ORDER,
  PARACLINICAL_CATALOG,
  PARACLINICAL_ORDER_SETS,
  PROVISIONAL_DIAGNOSIS_MAX,
  PROVISIONAL_DIAGNOSIS_MIN,
  type ParaclinicalCatalogItem,
  type ParaclinicalSubGroup,
} from "@/utils/paraclinicalCatalog";

type CategoryFilter = "all" | "laboratory" | "imaging";

export default function ClinicalOrderModal({
  patient,
  defaultDiagnosis,
  existingPendingCodes = [],
  onClose,
  onSubmitted,
}: {
  patient: ClinicalPatient;
  defaultDiagnosis?: string;
  existingPendingCodes?: string[];
  onClose: () => void;
  onSubmitted: (submission: {
    diagnosis: string;
    serviceCodes: string[];
    services: string[];
    priority: "routine" | "urgent";
    clinicalNote: string;
  }) => void;
}) {
  const initialDiag = (defaultDiagnosis || patient.diagnosis || "").trim();
  const [diagnosis, setDiagnosis] = useState(initialDiag);
  const [priority, setPriority] = useState<"routine" | "urgent">(
    patient.priority === "emergency" ? "urgent" : "routine",
  );
  const [clinicalNote, setClinicalNote] = useState("");
  const [categoryTab, setCategoryTab] = useState<CategoryFilter>("all");
  const [subGroupFilter, setSubGroupFilter] = useState<
    "all" | ParaclinicalSubGroup
  >("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCodes, setSelectedCodes] = useState<string[]>([]);
  const [error, setError] = useState("");

  const availableSubGroups = useMemo(() => {
    const groups = new Set<ParaclinicalSubGroup>();
    PARACLINICAL_CATALOG.forEach((item) => {
      if (categoryTab === "all" || item.category === categoryTab) {
        groups.add(item.subGroup);
      }
    });
    return Array.from(groups);
  }, [categoryTab]);

  const filteredCatalog = useMemo(() => {
    const keyword = searchQuery.trim().toLowerCase();
    return PARACLINICAL_CATALOG.filter((item) => {
      if (categoryTab !== "all" && item.category !== categoryTab) return false;
      if (subGroupFilter !== "all" && item.subGroup !== subGroupFilter)
        return false;
      if (!keyword) return true;
      return (
        item.serviceCode.toLowerCase().includes(keyword) ||
        item.serviceName.toLowerCase().includes(keyword) ||
        item.subGroup.toLowerCase().includes(keyword) ||
        item.description.toLowerCase().includes(keyword)
      );
    });
  }, [categoryTab, searchQuery, subGroupFilter]);

  const selectedItems = useMemo(() => {
    const map = new Map(
      PARACLINICAL_CATALOG.map((item) => [item.serviceCode, item]),
    );
    return selectedCodes
      .map((code) => map.get(code))
      .filter((item): item is ParaclinicalCatalogItem => Boolean(item));
  }, [selectedCodes]);

  const selectedLabItems = useMemo(
    () => selectedItems.filter((item) => item.category === "laboratory"),
    [selectedItems],
  );
  const selectedImagingItems = useMemo(
    () => selectedItems.filter((item) => item.category === "imaging"),
    [selectedItems],
  );
  const estimatedWaitMinutes = useMemo(() => {
    if (selectedItems.length === 0) return 0;
    return Math.max(...selectedItems.map((item) => item.estimatedMinutes));
  }, [selectedItems]);

  const toggleService = (code: string) => {
    setError("");
    setSelectedCodes((current) => {
      if (current.includes(code)) {
        return current.filter((item) => item !== code);
      }
      if (current.length >= MAX_SERVICES_PER_ORDER) {
        setError(
          `Một phiếu chỉ định có tối đa ${MAX_SERVICES_PER_ORDER} dịch vụ.`,
        );
        return current;
      }
      return [...current, code];
    });
  };

  const applyOrderSet = (codes: string[]) => {
    setError("");
    setSelectedCodes((current) => {
      const merged = Array.from(new Set([...current, ...codes]));
      if (merged.length > MAX_SERVICES_PER_ORDER) {
        setError(
          `Một phiếu chỉ định có tối đa ${MAX_SERVICES_PER_ORDER} dịch vụ.`,
        );
        return merged.slice(0, MAX_SERVICES_PER_ORDER);
      }
      return merged;
    });
  };

  const submit = () => {
    const cleanDiag = diagnosis.trim();
    if (
      cleanDiag.length < PROVISIONAL_DIAGNOSIS_MIN ||
      cleanDiag.length > PROVISIONAL_DIAGNOSIS_MAX
    ) {
      setError(
        `Chẩn đoán sơ bộ phải dài từ ${PROVISIONAL_DIAGNOSIS_MIN} đến ${PROVISIONAL_DIAGNOSIS_MAX} ký tự.`,
      );
      return;
    }
    if (selectedItems.length === 0) {
      setError("Phải chọn ít nhất một dịch vụ cận lâm sàng.");
      return;
    }
    onSubmitted({
      diagnosis: cleanDiag,
      serviceCodes: selectedItems.map((item) => item.serviceCode),
      services: selectedItems.map((item) => item.serviceName),
      priority,
      clinicalNote: clinicalNote.trim(),
    });
  };

  const labCount = PARACLINICAL_CATALOG.filter(
    (item) => item.category === "laboratory",
  ).length;
  const imagingCount = PARACLINICAL_CATALOG.filter(
    (item) => item.category === "imaging",
  ).length;

  return (
    <Modal
      titleId="clinical-order-title"
      descriptionId="clinical-order-patient"
      widthClass="max-w-5xl"
      onClose={onClose}
    >
      <div className="flex items-start justify-between gap-4 border-b border-border-subtle px-6 py-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2
              id="clinical-order-title"
              className="font-display text-xl font-semibold text-text-primary"
            >
              Tạo Phiếu Chỉ định Cận lâm sàng
            </h2>
            {priority === "urgent" && (
              <span className="inline-flex items-center gap-1 rounded-full bg-critical-bg px-2.5 py-0.5 text-xs font-bold text-critical">
                <Zap aria-hidden="true" strokeWidth={2} className="h-3 w-3" />
                Khẩn (STAT)
              </span>
            )}
          </div>
          <div
            id="clinical-order-patient"
            className="mt-1 text-sm text-text-secondary"
          >
            {patient.name} · <span className="font-mono">{patient.id}</span> ·{" "}
            {patient.age} tuổi · {patient.gender} · {patient.room}
          </div>
        </div>
        <Button
          variant="ghost"
          className="shrink-0 px-2"
          onClick={onClose}
          aria-label="Đóng hộp thoại"
        >
          <X aria-hidden="true" strokeWidth={1.75} className="h-5 w-5" />
        </Button>
      </div>

      <div className="space-y-5 p-6">
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-brand-surface font-mono text-xs font-bold text-brand-deep">
                01
              </span>
              <span className="font-display text-base font-semibold text-text-primary">
                Thông tin chỉ định lâm sàng
              </span>
            </div>

            <div
              role="group"
              aria-label="Mức độ ưu tiên"
              className="inline-flex rounded-lg border border-border-subtle bg-canvas p-1"
            >
              <button
                type="button"
                onClick={() => setPriority("routine")}
                className={`rounded-md px-3 py-1 text-xs font-semibold transition-colors ${
                  priority === "routine"
                    ? "bg-surface text-text-primary shadow-clinical-xs"
                    : "text-text-muted hover:text-text-primary"
                }`}
              >
                Thường quy
              </button>
              <button
                type="button"
                onClick={() => setPriority("urgent")}
                className={`inline-flex items-center gap-1 rounded-md px-3 py-1 text-xs font-semibold transition-colors ${
                  priority === "urgent"
                    ? "bg-critical text-surface shadow-clinical-xs"
                    : "text-text-muted hover:text-critical"
                }`}
              >
                <Zap aria-hidden="true" strokeWidth={2} className="h-3 w-3" />
                Khẩn cấp (STAT)
              </button>
            </div>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <label className="block">
              <span className="mb-1.5 flex items-center justify-between text-xs font-semibold text-text-secondary">
                <span>
                  Chẩn đoán sơ bộ / Lý do chỉ định{" "}
                  <span className="text-critical">*</span>
                </span>
                <span className="font-mono text-text-muted">
                  {diagnosis.trim().length}/{PROVISIONAL_DIAGNOSIS_MAX}
                </span>
              </span>
              <TextInput
                data-initial-focus
                maxLength={PROVISIONAL_DIAGNOSIS_MAX}
                value={diagnosis}
                placeholder="Nhập chẩn đoán sơ bộ (3 - 500 ký tự)..."
                aria-invalid={
                  Boolean(error) &&
                  diagnosis.trim().length < PROVISIONAL_DIAGNOSIS_MIN
                }
                onChange={(event) => {
                  setDiagnosis(event.target.value);
                  setError("");
                }}
              />
            </label>

            <label className="block">
              <span className="mb-1.5 flex items-center justify-between text-xs font-semibold text-text-secondary">
                <span>Chỉ dẫn kỹ thuật / Lưu ý lấy mẫu</span>
                <span className="font-mono text-text-muted">
                  {clinicalNote.length}/300
                </span>
              </span>
              <TextInput
                maxLength={300}
                value={clinicalNote}
                placeholder="VD: Nhịn ăn sáng, lưu ý nghi tràn dịch màng phổi phải..."
                onChange={(event) => setClinicalNote(event.target.value)}
              />
            </label>
          </div>
        </section>

        <section className="space-y-4 border-t border-border-subtle pt-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-brand-surface font-mono text-xs font-bold text-brand-deep">
                02
              </span>
              <div>
                <div className="font-display text-base font-semibold text-text-primary">
                  Danh mục dịch vụ Cận lâm sàng
                </div>
                <div className="text-xs text-text-muted">
                  Tìm kiếm theo mã/tên hoặc chọn nhanh theo gói thường dùng.
                </div>
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-border-subtle bg-canvas p-3">
            <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-text-secondary">
              <Sparkles
                aria-hidden="true"
                strokeWidth={1.75}
                className="h-3.5 w-3.5 text-brand-deep"
              />
              <span>Gói chỉ định nhanh:</span>
            </div>
            <div className="flex flex-wrap gap-2">
              {PARACLINICAL_ORDER_SETS.map((orderSet) => (
                <button
                  key={orderSet.id}
                  type="button"
                  title={orderSet.description}
                  onClick={() => applyOrderSet(orderSet.serviceCodes)}
                  className="rounded-lg border border-border-subtle bg-surface px-3 py-1.5 text-left text-xs transition-colors hover:border-brand-primary hover:bg-brand-surface"
                >
                  <span className="font-semibold text-text-primary">
                    + {orderSet.name}
                  </span>
                  <span className="ml-1.5 text-text-muted">
                    ({orderSet.serviceCodes.length} DV)
                  </span>
                </button>
              ))}
            </div>
          </div>

          <div className="grid gap-5 lg:grid-cols-[1.45fr_1fr]">
            <div className="space-y-3">
              <div className="relative">
                <Search
                  aria-hidden="true"
                  strokeWidth={1.75}
                  className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-text-muted"
                />
                <TextInput
                  value={searchQuery}
                  onChange={(event) => setSearchQuery(event.target.value)}
                  className="pl-9"
                  placeholder="Tìm theo mã (XN-HH-01) hoặc tên dịch vụ (X-quang, CBC, CRP)..."
                />
              </div>

              <div className="flex flex-wrap items-center gap-1 border-b border-border-subtle">
                {(
                  [
                    {
                      key: "all",
                      label: `Tất cả (${PARACLINICAL_CATALOG.length})`,
                    },
                    { key: "laboratory", label: `Xét nghiệm (${labCount})` },
                    { key: "imaging", label: `CĐHA & TDCN (${imagingCount})` },
                  ] as Array<{ key: CategoryFilter; label: string }>
                ).map((tab) => {
                  const active = categoryTab === tab.key;
                  return (
                    <button
                      key={tab.key}
                      type="button"
                      onClick={() => {
                        setCategoryTab(tab.key);
                        setSubGroupFilter("all");
                      }}
                      className={`rounded-t-lg px-3 py-2 text-xs font-semibold transition-colors ${
                        active
                          ? "border-b-2 border-brand-primary bg-brand-surface text-brand-deep"
                          : "text-text-muted hover:text-text-primary"
                      }`}
                    >
                      {tab.label}
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => setSubGroupFilter("all")}
                  className={`rounded-full px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                    subGroupFilter === "all"
                      ? "bg-brand-primary text-surface"
                      : "bg-subsurface text-text-secondary hover:bg-border-subtle"
                  }`}
                >
                  Tất cả nhóm
                </button>
                {availableSubGroups.map((group) => (
                  <button
                    key={group}
                    type="button"
                    onClick={() => setSubGroupFilter(group)}
                    className={`rounded-full px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                      subGroupFilter === group
                        ? "bg-brand-primary text-surface"
                        : "bg-subsurface text-text-secondary hover:bg-border-subtle"
                    }`}
                  >
                    {group}
                  </button>
                ))}
              </div>

              <div className="max-h-80 space-y-2 overflow-y-auto pr-1">
                {filteredCatalog.length ? (
                  filteredCatalog.map((item) => {
                    const checked = selectedCodes.includes(item.serviceCode);
                    const alreadyPending = existingPendingCodes.includes(
                      item.serviceCode,
                    );
                    return (
                      <button
                        key={item.serviceCode}
                        type="button"
                        aria-pressed={checked}
                        onClick={() => toggleService(item.serviceCode)}
                        className={`flex w-full items-start gap-3 rounded-xl border p-3 text-left transition-colors ${
                          checked
                            ? "border-brand-primary bg-brand-surface/70"
                            : "border-border-subtle bg-surface hover:border-border-strong hover:bg-canvas"
                        }`}
                      >
                        <span
                          className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded border ${
                            checked
                              ? "border-brand-primary bg-brand-primary text-surface"
                              : "border-border-strong bg-surface"
                          }`}
                        >
                          {checked && (
                            <Check
                              aria-hidden="true"
                              strokeWidth={2.25}
                              className="h-3.5 w-3.5"
                            />
                          )}
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="rounded bg-subsurface px-1.5 py-0.5 font-mono text-[11px] font-bold text-brand-deep">
                              {item.serviceCode}
                            </span>
                            <span className="text-sm font-semibold text-text-primary">
                              {item.serviceName}
                            </span>
                          </div>
                          <p className="mt-1 text-xs text-text-muted">
                            {item.description}
                          </p>
                          <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[11px] text-text-secondary">
                            <span className="rounded bg-canvas px-2 py-0.5 font-medium">
                              {item.subGroup}
                            </span>
                            <span className="inline-flex items-center gap-1 text-text-muted">
                              <Clock
                                aria-hidden="true"
                                strokeWidth={1.75}
                                className="h-3 w-3"
                              />
                              ~{item.estimatedMinutes} phút
                            </span>
                            {item.requiresMediaAttachment && (
                              <span className="inline-flex items-center gap-1 rounded bg-info-bg px-1.5 py-0.5 font-medium text-info">
                                <FileImage
                                  aria-hidden="true"
                                  strokeWidth={1.75}
                                  className="h-3 w-3"
                                />
                                Có ảnh/PDF
                              </span>
                            )}
                            {alreadyPending && (
                              <span className="rounded bg-warning-bg px-1.5 py-0.5 font-semibold text-warning">
                                Đang có phiếu chờ
                              </span>
                            )}
                          </div>
                        </div>
                      </button>
                    );
                  })
                ) : (
                  <div className="rounded-xl border border-dashed border-border-subtle p-6 text-center text-sm text-text-muted">
                    Không tìm thấy dịch vụ phù hợp với bộ lọc hiện tại.
                  </div>
                )}
              </div>
            </div>

            <aside className="flex flex-col justify-between rounded-xl border border-border-subtle bg-canvas p-4">
              <div className="space-y-3">
                <div className="flex items-center justify-between border-b border-border-subtle pb-2.5">
                  <div>
                    <div className="text-sm font-semibold text-text-primary">
                      Phiếu chỉ định tóm tắt
                    </div>
                    <div className="font-mono text-xs text-text-muted">
                      Đã chọn {selectedItems.length}/{MAX_SERVICES_PER_ORDER}{" "}
                      dịch vụ
                    </div>
                  </div>
                  {selectedItems.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setSelectedCodes([])}
                      className="text-xs font-semibold text-critical hover:underline"
                    >
                      Xóa tất cả
                    </button>
                  )}
                </div>

                {selectedItems.length === 0 ? (
                  <div className="py-10 text-center text-xs text-text-muted">
                    <FlaskConical
                      aria-hidden="true"
                      strokeWidth={1.5}
                      className="mx-auto mb-2 h-6 w-6 opacity-60"
                    />
                    Chưa chọn dịch vụ nào. Chọn ở danh sách bên trái hoặc dùng
                    Gói chỉ định nhanh.
                  </div>
                ) : (
                  <div className="max-h-72 space-y-3 overflow-y-auto pr-1">
                    {selectedLabItems.length > 0 && (
                      <SelectedGroup
                        title={`Xét nghiệm (${selectedLabItems.length})`}
                        items={selectedLabItems}
                        onRemove={toggleService}
                      />
                    )}
                    {selectedImagingItems.length > 0 && (
                      <SelectedGroup
                        title={`CĐHA & TDCN (${selectedImagingItems.length})`}
                        items={selectedImagingItems}
                        onRemove={toggleService}
                      />
                    )}
                  </div>
                )}
              </div>

              <div className="mt-4 space-y-2 border-t border-border-subtle pt-3 text-xs">
                <div className="flex items-center justify-between text-text-secondary">
                  <span>Thời gian dự kiến có KQ:</span>
                  <span className="font-mono font-semibold text-text-primary">
                    {estimatedWaitMinutes
                      ? `~${estimatedWaitMinutes} phút`
                      : "—"}
                  </span>
                </div>
                <div className="rounded-lg border border-info/20 bg-info-bg p-2.5 text-[11px] leading-relaxed text-info">
                  Tất cả dịch vụ đã chọn sẽ gộp thành 1 phiếu cha và điều phối
                  đồng thời tới phòng Xét nghiệm / CĐHA tương ứng.
                </div>
              </div>
            </aside>
          </div>
        </section>

        {error && (
          <div
            role="alert"
            className="rounded-lg border border-critical-border bg-critical-bg p-3 text-sm font-semibold text-critical"
          >
            {error}
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border-subtle bg-canvas px-6 py-4">
        <div className="text-xs text-text-muted">
          Mã phiếu sẽ được cấp tự động khi gửi sang hàng đợi KTV.
        </div>
        <div className="flex items-center gap-2">
          <Button variant="ghost" onClick={onClose}>
            Hủy
          </Button>
          <Button onClick={submit} disabled={selectedItems.length === 0}>
            Gửi chỉ định ({selectedItems.length} dịch vụ)
          </Button>
        </div>
      </div>
    </Modal>
  );
}

function SelectedGroup({
  title,
  items,
  onRemove,
}: {
  title: string;
  items: ParaclinicalCatalogItem[];
  onRemove: (code: string) => void;
}) {
  return (
    <div className="space-y-1.5">
      <div className="text-[11px] font-bold uppercase tracking-wide text-text-muted">
        {title}
      </div>
      {items.map((item) => (
        <div
          key={item.serviceCode}
          className="flex items-center justify-between gap-2 rounded-lg border border-border-subtle bg-surface px-2.5 py-2 text-xs"
        >
          <div className="min-w-0">
            <div className="truncate font-semibold text-text-primary">
              {item.serviceName}
            </div>
            <div className="font-mono text-[11px] text-text-muted">
              {item.serviceCode} · ~{item.estimatedMinutes}p
            </div>
          </div>
          <button
            type="button"
            onClick={() => onRemove(item.serviceCode)}
            aria-label={`Bỏ ${item.serviceName}`}
            className="rounded p-1 text-text-muted hover:bg-critical-bg hover:text-critical"
          >
            <X aria-hidden="true" strokeWidth={2} className="h-3.5 w-3.5" />
          </button>
        </div>
      ))}
    </div>
  );
}
