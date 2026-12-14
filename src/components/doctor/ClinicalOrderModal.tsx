import { useEffect, useMemo, useRef, useState } from "react"
import Button from "@/components/ui/Button"
import {
  Check,
  FileImage,
  FlaskConical,
  Search,
  X,
} from "@/components/ui/Icon"
import Modal from "@/components/ui/Modal"
import { Notice } from "@/components/ui/Notice"
import { TextInput } from "@/components/ui/TextInput"
import {
  createIdempotencyKey,
  getDetailedErrorMessage,
  isAbortError,
  paraclinicalService,
} from "@/services"
import type {
  ParaclinicalOrderResponse,
  ParaclinicalServiceResponse,
} from "@/types/paraclinical"
import {
  MAX_SERVICES_PER_ORDER,
  PROVISIONAL_DIAGNOSIS_MAX,
  PROVISIONAL_DIAGNOSIS_MIN,
} from "@/utils/paraclinicalCatalog"

type CategoryFilter = "ALL" | "LABORATORY" | "IMAGING"

export default function ClinicalOrderModal({
  encounterId,
  patient,
  defaultDiagnosis = "",
  existingPendingCodes = [],
  onClose,
  onCreated,
}: {
  encounterId: string
  patient: {
    id: string
    name: string
    age: number
    gender: string
    departmentLabel: string
  }
  defaultDiagnosis?: string
  existingPendingCodes?: string[]
  onClose: () => void
  onCreated: (order: ParaclinicalOrderResponse) => void
}) {
  const [diagnosis, setDiagnosis] = useState(defaultDiagnosis.trim())
  const [categoryTab, setCategoryTab] = useState<CategoryFilter>("ALL")
  const [searchQuery, setSearchQuery] = useState("")
  const [selectedCodes, setSelectedCodes] = useState<string[]>([])
  const [error, setError] = useState("")
  const [submitting, setSubmitting] = useState(false)

  const [servicesNonce, setServicesNonce] = useState(0)
  const [servicesState, setServicesState] = useState<{
    settledNonce: number
    items: ParaclinicalServiceResponse[]
    error: string | null
  }>({ settledNonce: -1, items: [], error: null })

  const loadingServices = servicesState.settledNonce !== servicesNonce

  const idempotencyRef = useRef<{ signature: string; key: string } | null>(null)

  useEffect(() => {
    const controller = new AbortController()
    let active = true

    paraclinicalService
      .listServices({ signal: controller.signal })
      .then((items) => {
        if (!active) return
        setServicesState({ settledNonce: servicesNonce, items, error: null })
      })
      .catch((err) => {
        if (!active || isAbortError(err)) return
        setServicesState({
          settledNonce: servicesNonce,
          items: [],
          error: getDetailedErrorMessage(
            err,
            "Không thể tải danh mục dịch vụ cận lâm sàng.",
          ),
        })
      })

    return () => {
      active = false
      controller.abort()
    }
  }, [servicesNonce])

  const catalog = servicesState.items

  const filteredCatalog = useMemo(() => {
    const keyword = searchQuery.trim().toLowerCase()
    return catalog.filter((item) => {
      if (categoryTab !== "ALL" && item.serviceType !== categoryTab) return false
      if (!keyword) return true
      return (
        item.serviceCode.toLowerCase().includes(keyword) ||
        item.serviceName.toLowerCase().includes(keyword) ||
        (item.description ?? "").toLowerCase().includes(keyword)
      )
    })
  }, [catalog, categoryTab, searchQuery])

  const selectedItems = useMemo(() => {
    const map = new Map(catalog.map((item) => [item.serviceCode, item]))
    return selectedCodes
      .map((code) => map.get(code))
      .filter((item): item is ParaclinicalServiceResponse => Boolean(item))
  }, [catalog, selectedCodes])

  const selectedLabItems = useMemo(
    () => selectedItems.filter((item) => item.serviceType === "LABORATORY"),
    [selectedItems],
  )
  const selectedImagingItems = useMemo(
    () => selectedItems.filter((item) => item.serviceType === "IMAGING"),
    [selectedItems],
  )

  const toggleService = (code: string) => {
    setError("")
    setSelectedCodes((current) => {
      if (current.includes(code)) {
        return current.filter((item) => item !== code)
      }
      if (current.length >= MAX_SERVICES_PER_ORDER) {
        setError(
          `Một phiếu chỉ định có tối đa ${MAX_SERVICES_PER_ORDER} dịch vụ.`,
        )
        return current
      }
      return [...current, code]
    })
  }

  const submit = async () => {
    if (submitting) return
    const cleanDiag = diagnosis.trim()
    if (
      cleanDiag.length < PROVISIONAL_DIAGNOSIS_MIN ||
      cleanDiag.length > PROVISIONAL_DIAGNOSIS_MAX
    ) {
      setError(
        `Chẩn đoán sơ bộ phải dài từ ${PROVISIONAL_DIAGNOSIS_MIN} đến ${PROVISIONAL_DIAGNOSIS_MAX} ký tự.`,
      )
      return
    }
    if (selectedItems.length === 0) {
      setError("Phải chọn ít nhất một dịch vụ cận lâm sàng.")
      return
    }

    const codes = selectedItems.map((item) => item.serviceCode)
    const signature = `${cleanDiag}\0${[...codes].sort().join(",")}`
    if (
      !idempotencyRef.current ||
      idempotencyRef.current.signature !== signature
    ) {
      idempotencyRef.current = {
        signature,
        key: createIdempotencyKey("cls"),
      }
    }

    setError("")
    setSubmitting(true)
    try {
      const created = await paraclinicalService.createOrder(
        encounterId,
        {
          provisionalDiagnosis: cleanDiag,
          serviceCodes: codes,
        },
        idempotencyRef.current.key,
      )
      onCreated(created)
    } catch (err) {
      setError(
        getDetailedErrorMessage(
          err,
          "Không thể gửi phiếu chỉ định cận lâm sàng.",
        ),
      )
    } finally {
      setSubmitting(false)
    }
  }

  const labCount = catalog.filter(
    (item) => item.serviceType === "LABORATORY",
  ).length
  const imagingCount = catalog.filter(
    (item) => item.serviceType === "IMAGING",
  ).length

  return (
    <Modal
      titleId="clinical-order-title"
      descriptionId="clinical-order-patient"
      widthClass="max-w-5xl"
      onClose={onClose}
    >
      <div className="flex items-start justify-between gap-4 border-b border-border-subtle px-6 py-4">
        <div>
          <h2
            id="clinical-order-title"
            className="font-display text-xl font-semibold text-text-primary"
          >
            Tạo Phiếu Chỉ định Cận lâm sàng
          </h2>
          <div
            id="clinical-order-patient"
            className="mt-1 text-sm text-text-secondary"
          >
            {patient.name} · <span className="font-mono">{patient.id}</span> ·{" "}
            {patient.age} tuổi · {patient.gender} · {patient.departmentLabel}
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
        <section className="space-y-3">
          <div className="flex items-center gap-2.5">
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-brand-surface font-mono text-xs font-bold text-brand-deep">
              01
            </span>
            <span className="font-display text-base font-semibold text-text-primary">
              Chẩn đoán sơ bộ / Lý do chỉ định
            </span>
          </div>

          <label className="block">
            <span className="mb-1.5 flex items-center justify-between text-xs font-semibold text-text-secondary">
              <span>
                Chẩn đoán sơ bộ <span className="text-critical">*</span>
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
                setDiagnosis(event.target.value)
                setError("")
              }}
            />
          </label>
        </section>

        <section className="space-y-4 border-t border-border-subtle pt-5">
          <div className="flex items-center gap-2.5">
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-brand-surface font-mono text-xs font-bold text-brand-deep">
              02
            </span>
            <div>
              <div className="font-display text-base font-semibold text-text-primary">
                Danh mục dịch vụ Cận lâm sàng
              </div>
              <div className="text-xs text-text-muted">
                Dữ liệu dịch vụ đang hoạt động từ hệ thống.
              </div>
            </div>
          </div>

          {servicesState.error ? (
            <Notice tone="error">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <span>{servicesState.error}</span>
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => setServicesNonce((n) => n + 1)}
                >
                  Thử lại
                </Button>
              </div>
            </Notice>
          ) : (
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
                    placeholder="Tìm theo mã hoặc tên dịch vụ..."
                  />
                </div>

                <div className="flex flex-wrap items-center gap-1 border-b border-border-subtle">
                  {(
                    [
                      { key: "ALL", label: `Tất cả (${catalog.length})` },
                      {
                        key: "LABORATORY",
                        label: `Xét nghiệm (${labCount})`,
                      },
                      {
                        key: "IMAGING",
                        label: `CĐHA & TDCN (${imagingCount})`,
                      },
                    ] as Array<{ key: CategoryFilter; label: string }>
                  ).map((tab) => {
                    const active = categoryTab === tab.key
                    return (
                      <button
                        key={tab.key}
                        type="button"
                        onClick={() => setCategoryTab(tab.key)}
                        className={`rounded-t-lg px-3 py-2 text-xs font-semibold transition-colors ${
                          active
                            ? "border-b-2 border-brand-primary bg-brand-surface text-brand-deep"
                            : "text-text-muted hover:text-text-primary"
                        }`}
                      >
                        {tab.label}
                      </button>
                    )
                  })}
                </div>

                <div className="max-h-80 space-y-2 overflow-y-auto pr-1">
                  {loadingServices ? (
                    <div className="rounded-xl border border-border-subtle p-6 text-center text-sm text-text-muted">
                      Đang tải danh mục dịch vụ...
                    </div>
                  ) : filteredCatalog.length ? (
                    filteredCatalog.map((item) => {
                      const checked = selectedCodes.includes(item.serviceCode)
                      const alreadyPending = existingPendingCodes.includes(
                        item.serviceCode,
                      )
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
                            {item.description && (
                              <p className="mt-1 text-xs text-text-muted">
                                {item.description}
                              </p>
                            )}
                            <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[11px] text-text-secondary">
                              <span className="rounded bg-canvas px-2 py-0.5 font-medium">
                                {item.serviceType === "LABORATORY"
                                  ? "Xét nghiệm"
                                  : "Chẩn đoán hình ảnh"}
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
                      )
                    })
                  ) : (
                    <div className="rounded-xl border border-dashed border-border-subtle p-6 text-center text-sm text-text-muted">
                      Không tìm thấy dịch vụ phù hợp với từ khóa.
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
                      Chưa chọn dịch vụ nào.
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

                <div className="mt-4 rounded-lg border border-info/20 bg-info-bg p-2.5 text-[11px] leading-relaxed text-info">
                  Các dịch vụ đã chọn sẽ gộp thành 1 phiếu chỉ định gắn với lượt
                  khám {encounterId} và chuyển sang hàng đợi Kỹ thuật viên CLS.
                </div>
              </aside>
            </div>
          )}
        </section>

        {error && <Notice tone="error">{error}</Notice>}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border-subtle bg-canvas px-6 py-4">
        <div className="text-xs text-text-muted">
          Gửi trùng sẽ tự động chống lặp qua Idempotency-Key.
        </div>
        <div className="flex items-center gap-2">
          <Button variant="ghost" onClick={onClose}>
            Hủy
          </Button>
          <Button
            onClick={() => void submit()}
            disabled={submitting || selectedItems.length === 0}
          >
            {submitting
              ? "Đang gửi chỉ định..."
              : `Gửi chỉ định (${selectedItems.length} dịch vụ)`}
          </Button>
        </div>
      </div>
    </Modal>
  )
}

function SelectedGroup({
  title,
  items,
  onRemove,
}: {
  title: string
  items: ParaclinicalServiceResponse[]
  onRemove: (code: string) => void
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
              {item.serviceCode}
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
  )
}
