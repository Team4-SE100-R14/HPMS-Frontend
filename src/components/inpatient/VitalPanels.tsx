import { useState, type ReactNode } from "react"
import Button from "@/components/ui/Button"
import Pagination from "@/components/ui/Pagination"
import { TextArea, TextInput } from "@/components/ui/TextInput"
import {
  Activity,
  AlertTriangle,
  ChevronRight,
  Clock,
  X,
} from "@/components/ui/Icon"
import type { InpatientRecord } from "@/utils/inpatient"
import {
  assessment,
  classify,
  formatValue,
  formValuesFromStrings,
  levelClasses,
  levelLabel,
  METRICS,
  type Connection,
  type Evaluation,
  type Level,
  type MetricKey,
  type VitalAlertItem,
  type VitalBanner,
  type VitalRecord,
} from "./inpatientVitals"

function Chip({ level, children }: { level: Level; children: ReactNode }) {
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2 py-1 text-xs font-semibold ${levelClasses[level]}`}
    >
      {children}
    </span>
  )
}

function Card({
  children,
  className = "",
}: {
  children: ReactNode
  className?: string
}) {
  return (
    <section
      className={`rounded-xl border border-border-subtle bg-surface shadow-clinical-xs ${className}`}
    >
      {children}
    </section>
  )
}

export function VitalEntrySection({
  record,
  canEdit,
  form,
  setForm,
  measuredAt,
  setMeasuredAt,
  note,
  setNote,
  touched,
  setTouched,
  errors,
  evaluation,
  histories,
  metric,
  setMetric,
  thresholdOpen,
  setThresholdOpen,
  onSave,
  onClear,
}: {
  record: InpatientRecord
  canEdit: boolean
  form: Record<MetricKey, string>
  setForm: React.Dispatch<React.SetStateAction<Record<MetricKey, string>>>
  measuredAt: string
  setMeasuredAt: (value: string) => void
  note: string
  setNote: (value: string) => void
  touched: Record<string, boolean>
  setTouched: React.Dispatch<React.SetStateAction<Record<string, boolean>>>
  errors: Partial<Record<MetricKey | "time", string>>
  evaluation: Evaluation | null
  histories: VitalRecord[]
  metric: MetricKey
  setMetric: (metric: MetricKey) => void
  thresholdOpen: boolean
  setThresholdOpen: (value: boolean) => void
  onSave: () => void
  onClear: () => void
}) {
  const discharged = record.status === "discharged"
  const waiting = record.status === "waiting"
  const locked = discharged || waiting
  const preview = formValuesFromStrings(form)
  const missing = Object.values(form).some((value) => value === "")

  return (
    <div className="grid grid-cols-1 items-start gap-5 2xl:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
      <div className="space-y-5">
        {canEdit ? (
          <Card className="p-5">
            <div className="mb-5 flex items-center justify-between">
              <div>
                <h2 className="font-display text-lg font-bold">
                  Nhập phiếu sinh hiệu
                </h2>
                <p className="mt-1 text-xs text-text-muted">
                  Các trường chỉ số đều không bắt buộc, có thể lưu phiếu một phần.
                </p>
              </div>
              <span className="rounded-lg bg-brand-surface p-2 text-brand-deep">
                <Activity aria-hidden="true" className="h-5 w-5" />
              </span>
            </div>
            {discharged && (
              <div className="mb-4 flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm font-medium text-amber-800">
                <AlertTriangle aria-hidden="true" className="h-5 w-5 shrink-0" />
                <span>Bệnh nhân đã xuất viện, không thể ghi sinh hiệu.</span>
              </div>
            )}
            {waiting && (
              <div className="mb-4 flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm font-medium text-amber-800">
                <AlertTriangle aria-hidden="true" className="h-5 w-5 shrink-0" />
                <span>Người bệnh chưa xếp giường, hãy xếp giường trước khi ghi sinh hiệu.</span>
              </div>
            )}
            <fieldset disabled={locked} className="disabled:opacity-60">
              <label
                className="mb-1.5 block text-sm font-semibold text-text-secondary"
                htmlFor="measuredAt"
              >
                Thời gian đo <span className="text-red-600">*</span>
              </label>
              <TextInput
                id="measuredAt"
                type="datetime-local"
                value={measuredAt}
                onChange={(event) => setMeasuredAt(event.target.value)}
                onBlur={() =>
                  setTouched((current) => ({ ...current, time: true }))
                }
                className={
                  touched.time && errors.time ? "border-red-400 bg-red-50" : ""
                }
              />
              {touched.time && errors.time && (
                <p className="mt-1 text-xs text-red-600">{errors.time}</p>
              )}
              <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-2">
                {METRICS.map((item) => {
                  const level = classify(item.key, preview[item.key])
                  const showError = touched[item.key] && errors[item.key]
                  return (
                    <label
                      key={item.key}
                      className="block text-sm font-semibold text-text-secondary"
                    >
                      <span className="mb-1.5 flex items-center justify-between">
                        <span>{item.label}</span>
                        <span
                          className={`h-2.5 w-2.5 rounded-full ${
                            level === "red"
                              ? "bg-red-500"
                              : level === "yellow"
                                ? "bg-amber-500"
                                : level === "normal"
                                  ? "bg-emerald-500"
                                  : "bg-slate-300"
                          }`}
                        />
                      </span>
                      <div className="relative">
                        <TextInput
                          type="number"
                          step={item.key === "temp" ? "0.1" : "1"}
                          value={form[item.key]}
                          onChange={(event) =>
                            setForm((current) => ({
                              ...current,
                              [item.key]: event.target.value,
                            }))
                          }
                          onBlur={() =>
                            setTouched((current) => ({
                              ...current,
                              [item.key]: true,
                            }))
                          }
                          placeholder="—"
                          className={`pr-20 font-mono ${
                            showError ? "border-red-400 bg-red-50" : ""
                          }`}
                        />
                        <span className="pointer-events-none absolute right-3 top-3 text-xs font-normal text-text-muted">
                          {item.unit}
                        </span>
                      </div>
                      <span
                        className={`mt-1 block text-xs font-normal ${
                          showError ? "text-red-600" : "text-text-muted"
                        }`}
                      >
                        {showError || item.helper}
                      </span>
                    </label>
                  )
                })}
              </div>
              <label className="mt-4 block text-sm font-semibold text-text-secondary">
                Ghi chú{" "}
                <span className="font-normal text-text-muted">
                  (không bắt buộc)
                </span>
                <TextArea
                  rows={2}
                  value={note}
                  onChange={(event) => setNote(event.target.value)}
                  className="mt-1.5 resize-none"
                  placeholder="Nhập ghi chú điều dưỡng nếu có"
                />
              </label>
              {missing && (
                <div className="mt-4 flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs leading-relaxed text-amber-800">
                  <AlertTriangle
                    aria-hidden="true"
                    className="h-4 w-4 shrink-0"
                  />
                  <span>
                    Một số chỉ số chưa được nhập. Chỉ số thiếu sẽ được đánh dấu
                    “Thiếu” và không bao giờ được coi là bình thường.
                  </span>
                </div>
              )}
              <div className="mt-5 flex justify-end gap-2">
                <Button variant="ghost" onClick={onClear}>
                  Xóa trắng
                </Button>
                <Button onClick={onSave} disabled={locked}>
                  Lưu sinh hiệu
                </Button>
              </div>
            </fieldset>
          </Card>
        ) : (
          <Card className="border-brand-primary bg-brand-surface p-5">
            <div className="flex gap-3 text-brand-deep">
              <AlertTriangle aria-hidden="true" className="h-5 w-5 shrink-0" />
              <div>
                <h2 className="font-display font-bold">Hồ sơ chỉ đọc</h2>
                <p className="mt-1 text-sm">
                  Chỉ điều dưỡng được nhập sinh hiệu. Bác sĩ có thể xem đầy đủ
                  diễn tiến và ngưỡng cảnh báo.
                </p>
              </div>
            </div>
          </Card>
        )}
        {evaluation && <VitalEvaluationCard evaluation={evaluation} />}
        <VitalThresholdReference
          open={thresholdOpen}
          setOpen={setThresholdOpen}
        />
      </div>
      <VitalHistoryCard
        records={histories}
        metric={metric}
        setMetric={setMetric}
      />
    </div>
  )
}

export function VitalEvaluationCard({
  evaluation,
}: {
  evaluation: Evaluation
}) {
  const resultLevel =
    evaluation.result === "red"
      ? "red"
      : evaluation.result === "yellow"
        ? "yellow"
        : "normal"
  const title =
    evaluation.result === "red"
      ? "R1 · Cảnh báo ĐỎ"
      : evaluation.result === "yellow"
        ? "R2 · Cảnh báo VÀNG"
        : "R3 · Ổn định"
  const explanation =
    evaluation.result === "red"
      ? "Có từ 1 chỉ số Đỏ trở lên."
      : evaluation.result === "yellow"
        ? "Không có chỉ số Đỏ và có từ 2 chỉ số Vàng trở lên."
        : "Không có chỉ số Đỏ và có ít hơn 2 chỉ số Vàng. Không tạo cảnh báo."

  return (
    <Card className="animate-fade-in overflow-hidden">
      <div className="border-b border-border-subtle p-5">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-lg font-bold">
              Kết quả đánh giá phiếu vừa lưu
            </h2>
            <p className="mt-1 text-xs text-text-muted">
              Hệ thống không dùng điểm tổng hợp (NEWS2, MEWS); mỗi chỉ số được
              đánh giá độc lập.
            </p>
          </div>
          <span className="text-xs text-text-muted">Đánh giá tức thời</span>
        </div>
      </div>
      <div className="p-5">
        <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-text-muted">
          Phân loại từng chỉ số
        </p>
        <div className="overflow-hidden rounded-lg border border-border-subtle">
          <table className="w-full text-left text-sm">
            <thead className="bg-subsurface text-xs text-text-muted">
              <tr>
                <th className="px-3 py-2">Chỉ số</th>
                <th className="px-3 py-2">Giá trị</th>
                <th className="px-3 py-2">Phân loại</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-subtle">
              {METRICS.map((item) => (
                <tr key={item.key}>
                  <td className="px-3 py-2 font-medium">{item.label}</td>
                  <td className="px-3 py-2 font-mono">
                    {formatValue(item.key, evaluation.values[item.key])}
                  </td>
                  <td className="px-3 py-2">
                    <Chip level={evaluation.levels[item.key]}>
                      {levelLabel[evaluation.levels[item.key]]}
                    </Chip>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="my-4 flex flex-wrap gap-2">
          <Chip level="red">Số chỉ số Đỏ: {evaluation.red}</Chip>
          <Chip level="yellow">Số chỉ số Vàng: {evaluation.yellow}</Chip>
          <Chip level="missing">Chỉ số thiếu: {evaluation.missing}</Chip>
        </div>
        <div className={`rounded-lg border p-4 ${levelClasses[resultLevel]}`}>
          <div className="flex flex-wrap items-center gap-2">
            <Chip level={resultLevel}>{title}</Chip>
            <strong className="text-sm">{explanation}</strong>
          </div>
          <p className="mt-3 border-t border-current/20 pt-3 text-sm font-medium">
            {evaluation.outcome}
          </p>
        </div>
      </div>
    </Card>
  )
}

export function VitalHistoryCard({
  records,
  metric,
  setMetric,
}: {
  records: VitalRecord[]
  metric: MetricKey
  setMetric: (metric: MetricKey) => void
}) {
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(5)
  const totalPages = Math.max(1, Math.ceil(records.length / pageSize))
  const safePage = Math.min(page, totalPages)
  const paginatedRecords = records.slice(
    (safePage - 1) * pageSize,
    safePage * pageSize,
  )
  const chronological = [...records].reverse()
  const values = chronological
    .map((item) => item[metric])
    .filter((value): value is number => value !== null)
  const min = Math.min(...values, 0)
  const max = Math.max(...values, 100)
  const range = Math.max(max - min, 1)
  const points = chronological
    .map((item, index) => {
      const value = item[metric]
      if (value === null) return null
      const x =
        chronological.length === 1
          ? 50
          : 7 + (index / (chronological.length - 1)) * 86
      const y = 88 - ((value - min) / range) * 66
      return `${x},${y}`
    })
    .filter(Boolean)
    .join(" ")

  return (
    <Card className="overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border-subtle p-5">
        <div>
          <h2 className="font-display text-lg font-bold">Lịch sử sinh hiệu</h2>
          <p className="mt-1 text-xs text-text-muted">
            Bản ghi chỉ được thêm mới, không thể sửa hoặc xóa.
          </p>
        </div>
        <label className="text-xs font-semibold text-text-secondary">
          Chỉ số:{" "}
          <select
            aria-label="Chọn chỉ số biểu đồ sinh hiệu"
            value={metric}
            onChange={(event) => setMetric(event.target.value as MetricKey)}
            className="ml-2 rounded-lg border border-border-subtle bg-canvas px-3 py-2 text-sm"
          >
            {METRICS.map((item) => (
              <option key={item.key} value={item.key}>
                {item.label}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="border-b border-border-subtle bg-canvas p-5">
        <div className="mb-2 flex justify-between text-xs text-text-muted">
          <span>24 giờ gần nhất</span>
          <span className="flex items-center gap-3">
            <i className="h-2 w-2 rounded-full bg-red-400" /> Vùng đỏ{" "}
            <i className="h-2 w-2 rounded-full bg-amber-400" /> Vùng vàng
          </span>
        </div>
        <svg
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          className="h-40 w-full overflow-visible"
          role="img"
          aria-label="Biểu đồ lịch sử sinh hiệu"
        >
          <rect x="0" y="0" width="100" height="22" className="fill-red-50" />
          <rect x="0" y="22" width="100" height="18" className="fill-amber-50" />
          <rect
            x="0"
            y="40"
            width="100"
            height="30"
            className="fill-emerald-50"
          />
          <rect x="0" y="70" width="100" height="18" className="fill-amber-50" />
          <rect x="0" y="88" width="100" height="12" className="fill-red-50" />
          {[22, 40, 70, 88].map((y) => (
            <line
              key={y}
              x1="0"
              y1={y}
              x2="100"
              y2={y}
              className="stroke-slate-200"
              strokeWidth="0.5"
              strokeDasharray="2 2"
            />
          ))}
          {points && (
            <polyline
              points={points}
              fill="none"
              className="stroke-cyan-700"
              strokeWidth="2"
              vectorEffect="non-scaling-stroke"
            />
          )}
          {chronological.map((item, index) => {
            const value = item[metric]
            if (value === null) return null
            const x =
              chronological.length === 1
                ? 50
                : 7 + (index / (chronological.length - 1)) * 86
            const y = 88 - ((value - min) / range) * 66
            return (
              <circle
                key={item.id}
                cx={x}
                cy={y}
                r="2"
                className={
                  classify(metric, value) === "red"
                    ? "fill-red-600"
                    : classify(metric, value) === "yellow"
                      ? "fill-amber-500"
                      : "fill-emerald-600"
                }
              />
            )
          })}
        </svg>
      </div>
      {records.length === 0 ? (
        <div className="px-5 py-12 text-center text-sm text-text-muted">
          Chưa có phiếu sinh hiệu nào được ghi nhận cho hồ sơ này.
        </div>
      ) : (
        <div className="max-h-[34rem] overflow-auto">
          <table className="w-full min-w-[62rem] text-left text-xs">
            <thead className="sticky top-0 bg-subsurface text-text-muted">
              <tr>
                {[
                  "Mã phiếu",
                  "Thời gian đo",
                  "Nhịp thở",
                  "SpO2",
                  "Mạch",
                  "HA (tâm thu/tâm trương)",
                  "Nhiệt độ",
                  "Trạng thái",
                  "Người ghi",
                ].map((value) => (
                  <th
                    key={value}
                    className="whitespace-nowrap px-3 py-3 font-semibold"
                  >
                    {value}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-border-subtle">
              {paginatedRecords.map((record) => {
                const evaluated = assessment(record)
                const status =
                  evaluated.result === "red"
                    ? ["red", "Cảnh báo đỏ"]
                    : evaluated.result === "yellow"
                      ? ["yellow", "Cảnh báo vàng"]
                      : evaluated.missing
                        ? ["missing", "Thiếu sinh hiệu"]
                        : ["normal", "Ổn định"]
                return (
                  <tr key={record.id} className="hover:bg-canvas">
                    <td className="px-3 py-3 font-mono font-semibold text-brand-deep">
                      {record.id}
                    </td>
                    <td className="whitespace-nowrap px-3 py-3">
                      {record.time}
                    </td>
                    {(["rr", "spo2", "pulse"] as MetricKey[]).map((key) => (
                      <td key={key} className="px-3 py-3">
                        <Chip level={evaluated.levels[key]}>
                          {formatValue(key, record[key], true)}
                        </Chip>
                      </td>
                    ))}
                    <td className="px-3 py-3">
                      <Chip
                        level={
                          evaluated.levels.sys === "red" ||
                          evaluated.levels.dia === "red"
                            ? "red"
                            : evaluated.levels.sys === "yellow" ||
                                evaluated.levels.dia === "yellow"
                              ? "yellow"
                              : record.sys === null || record.dia === null
                                ? "missing"
                                : "normal"
                        }
                      >
                        {record.sys === null || record.dia === null
                          ? "Thiếu"
                          : `${record.sys}/${record.dia}`}
                      </Chip>
                    </td>
                    <td className="px-3 py-3">
                      <Chip level={evaluated.levels.temp}>
                        {formatValue("temp", record.temp, true)}
                      </Chip>
                    </td>
                    <td className="px-3 py-3">
                      <Chip level={status[0] as Level}>{status[1]}</Chip>
                    </td>
                    <td className="whitespace-nowrap px-3 py-3 text-text-secondary">
                      {record.recorder}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
      <Pagination
        currentPage={safePage}
        totalPages={totalPages}
        totalItems={records.length}
        pageSize={pageSize}
        onPageChange={setPage}
        onPageSizeChange={setPageSize}
        pageSizeOptions={[5, 10, 20]}
        itemLabel="phiếu sinh hiệu"
      />
    </Card>
  )
}

export function VitalThresholdReference({
  open,
  setOpen,
}: {
  open: boolean
  setOpen: (value: boolean) => void
}) {
  const rows = [
    ["Nhịp thở (lần/phút)", "≤ 8 hoặc ≥ 25", "9–11 hoặc 21–24", "12–20"],
    ["SpO2 (%)", "≤ 91", "92–93", "94–100"],
    ["Mạch (lần/phút)", "≤ 40 hoặc ≥ 131", "41–50 hoặc 101–130", "51–100"],
    [
      "Huyết áp tâm thu (mmHg)",
      "≤ 90 hoặc ≥ 220",
      "91–100 hoặc 141–219",
      "101–140",
    ],
    [
      "Huyết áp tâm trương (mmHg)",
      "≤ 49 hoặc ≥ 120",
      "50–59 hoặc 90–119",
      "60–89",
    ],
    [
      "Nhiệt độ (°C)",
      "≤ 35,0 hoặc ≥ 39,1",
      "35,1–36,0 hoặc 38,1–39,0",
      "36,1–38,0",
    ],
  ]

  return (
    <Card className="overflow-hidden">
      <Button
        variant="ghost"
        onClick={() => setOpen(!open)}
        className="flex w-full items-center justify-between !rounded-none p-5 text-left"
      >
        <span>
          <strong className="font-display text-base">Ngưỡng cảnh báo</strong>
          <span className="ml-2 text-xs font-normal text-text-muted">
            Tham chiếu chỉ đọc
          </span>
        </span>
        <span className={`transition-transform ${open ? "rotate-90" : ""}`}>
          <ChevronRight aria-hidden="true" className="h-5 w-5" />
        </span>
      </Button>
      {open && (
        <div className="border-t border-border-subtle p-5">
          <p className="mb-3 text-xs text-text-muted">
            Ngưỡng mặc định do hội đồng y khoa duyệt theo từng khoa.
          </p>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-subsurface">
                <tr>
                  <th className="px-3 py-2">Chỉ số</th>
                  <th className="px-3 py-2 text-red-700">Đỏ</th>
                  <th className="px-3 py-2 text-amber-700">Vàng</th>
                  <th className="px-3 py-2 text-emerald-700">Bình thường</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-subtle">
                {rows.map((row) => (
                  <tr key={row[0]}>
                    {row.map((cell, index) => (
                      <td
                        key={cell}
                        className={`px-3 py-2 ${index === 0 ? "font-semibold" : "font-mono"}`}
                      >
                        {cell}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-3 rounded-lg bg-subsurface p-3 text-xs text-text-secondary">
            Chỉ số chưa ghi nhận = “Thiếu”, không bao giờ coi là bình thường và
            không sinh cảnh báo giả. Chống trùng 15 phút theo cùng bệnh nhân +
            cùng chỉ số + cùng mức độ; leo thang Vàng → Đỏ bỏ qua chống trùng.
          </p>
        </div>
      )}
    </Card>
  )
}

export function VitalAlertsPanel({
  alerts,
  filter,
  onFilter,
  onOpenRecord,
  onAcknowledge,
}: {
  alerts: VitalAlertItem[]
  filter: "all" | "unread" | "red" | "yellow"
  onFilter: (value: "all" | "unread" | "red" | "yellow") => void
  onOpenRecord: (recordId: string) => void
  onAcknowledge: (id: string) => void
}) {
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(5)
  const totalPages = Math.max(1, Math.ceil(alerts.length / pageSize))
  const safePage = Math.min(page, totalPages)
  const paginatedAlerts = alerts.slice(
    (safePage - 1) * pageSize,
    safePage * pageSize,
  )
  const filters = [
    { id: "all", label: "Tất cả" },
    { id: "unread", label: "Chưa xác nhận" },
    { id: "red", label: "Đỏ" },
    { id: "yellow", label: "Vàng" },
  ] as const

  return (
    <Card className="overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border-subtle p-4">
        <div className="flex flex-wrap gap-2" role="group" aria-label="Lọc cảnh báo">
          {filters.map((item) => (
            <Button
              key={item.id}
              variant="ghost"
              onClick={() => {
                setPage(1)
                onFilter(item.id)
              }}
              aria-pressed={filter === item.id}
              className={`rounded-full border !px-3 !py-1.5 text-xs ${
                filter === item.id
                  ? "border-brand-primary bg-brand-surface text-brand-deep"
                  : "border-border-subtle"
              }`}
            >
              {item.label}
            </Button>
          ))}
        </div>
        <span className="text-xs text-text-muted">
          {alerts.length} cảnh báo phù hợp
        </span>
      </div>
      {alerts.length === 0 ? (
        <div className="py-14 text-center text-sm text-text-muted">
          Không có cảnh báo sinh hiệu nào khớp bộ lọc hiện tại.
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-subsurface text-xs text-text-muted">
              <tr>
                {[
                  "Mã cảnh báo",
                  "Giường",
                  "Bệnh nhân",
                  "Mức độ",
                  "Thông số vi phạm",
                  "Giá trị",
                  "Thời gian",
                  "Trạng thái",
                  "Thao tác",
                ].map((value) => (
                  <th
                    key={value}
                    className="whitespace-nowrap px-4 py-3 font-semibold"
                  >
                    {value}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-border-subtle">
              {paginatedAlerts.map((item) => (
                <tr
                  key={item.id}
                  onClick={() => onOpenRecord(item.recordId)}
                  className="cursor-pointer hover:bg-canvas"
                >
                  <td className="px-4 py-4 font-mono text-xs font-semibold text-brand-deep">
                    {item.id}
                  </td>
                  <td className="px-4 py-4 font-mono font-bold">
                    {item.bedCode}
                  </td>
                  <td className="whitespace-nowrap px-4 py-4">
                    <p className="font-semibold">{item.patientName}</p>
                    <p className="text-xs text-text-muted">
                      {item.patientId} · {item.recordId}
                    </p>
                  </td>
                  <td className="px-4 py-4">
                    <Chip level={item.level}>
                      {item.level === "red" ? "Nguy hiểm" : "Cảnh báo"}
                    </Chip>
                  </td>
                  <td className="px-4 py-4">{item.parameter}</td>
                  <td className="whitespace-nowrap px-4 py-4 font-mono font-semibold">
                    {item.value}
                  </td>
                  <td className="whitespace-nowrap px-4 py-4 text-text-secondary">
                    {item.time}
                  </td>
                  <td className="px-4 py-4">
                    <Chip level={item.acknowledged ? "normal" : "missing"}>
                      {item.acknowledged ? "Đã xác nhận" : "Chưa xác nhận"}
                    </Chip>
                  </td>
                  <td className="px-4 py-4">
                    {!item.acknowledged ? (
                      <Button
                        onClick={(event) => {
                          event.stopPropagation()
                          onAcknowledge(item.id)
                        }}
                        className="!px-3 !py-1.5 text-xs"
                      >
                        Xác nhận
                      </Button>
                    ) : (
                      <span className="text-xs text-text-muted">Đã xử lý</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <Pagination
        currentPage={safePage}
        totalPages={totalPages}
        totalItems={alerts.length}
        pageSize={pageSize}
        onPageChange={setPage}
        onPageSizeChange={setPageSize}
        pageSizeOptions={[5, 10, 20]}
        itemLabel="cảnh báo"
      />
    </Card>
  )
}

export function VitalBanners({
  banners,
  onOpenRecord,
  onDismiss,
}: {
  banners: VitalBanner[]
  onOpenRecord: (recordId: string) => void
  onDismiss: (id: string) => void
}) {
  if (banners.length === 0) return null
  return (
    <div className="fixed right-5 top-20 z-50 flex w-96 max-w-[calc(100vw-2.5rem)] flex-col gap-2">
      {banners.map((banner) => (
        <div
          key={banner.id}
          role="button"
          tabIndex={0}
          onClick={() => onOpenRecord(banner.recordId)}
          onKeyDown={(event) =>
            event.key === "Enter" && onOpenRecord(banner.recordId)
          }
          className={`cursor-pointer rounded-2xl border border-l-4 bg-surface p-4 shadow-clinical-lg ${
            banner.level === "red"
              ? "border-sptt-red-border border-l-sptt-red-border"
              : "border-sptt-yellow-border border-l-sptt-yellow-border"
          }`}
        >
          <div className="flex items-start gap-3">
            <span
              className={`mt-0.5 ${
                banner.level === "red" ? "text-red-600" : "text-amber-600"
              }`}
            >
              <AlertTriangle aria-hidden="true" className="h-5 w-5" />
            </span>
            <div className="min-w-0 flex-1">
              <p
                className={`text-xs font-bold ${
                  banner.level === "red" ? "text-red-700" : "text-amber-700"
                }`}
              >
                [{banner.level === "red" ? "NGUY HIỂM" : "CẢNH BÁO"}] ·{" "}
                {banner.time}
              </p>
              <p className="mt-1 text-sm font-semibold text-text-primary">
                Giường {banner.bedCode} - {banner.patientName}
              </p>
              <p className="mt-0.5 text-xs text-text-secondary">
                {banner.message}
              </p>
            </div>
            <Button
              variant="ghost"
              aria-label="Đóng thông báo"
              onClick={(event) => {
                event.stopPropagation()
                onDismiss(banner.id)
              }}
              className="!-m-2 !p-2"
            >
              <X aria-hidden="true" className="h-4 w-4" />
            </Button>
          </div>
        </div>
      ))}
    </div>
  )
}

export function VitalDemoPanel(props: {
  open: boolean
  setOpen: (value: boolean) => void
  simulatedMinutes: number
  clockLabel: string
  addMinutes: (value: number) => void
  fillScenario: (value: string) => void
  connection: Connection
  onRed: () => void
  onYellow: () => void
  onDisconnect: () => void
  onReconnect: () => void
  onRefresh: () => void
  onReset: () => void
}) {
  const {
    simulatedMinutes,
    clockLabel,
    addMinutes,
    fillScenario,
    connection,
    onRed,
    onYellow,
    onDisconnect,
    onReconnect,
    onRefresh,
    onReset,
    open,
    setOpen,
  } = props
  const demoButton =
    "border border-border-subtle bg-surface !px-2.5 !py-1.5 text-left text-xs"

  return (
    <div className="fixed bottom-4 left-4 z-50 w-[27rem] max-w-[calc(100vw-2rem)]">
      {open && (
        <Card className="mb-2 max-h-[70vh] overflow-auto p-4 shadow-xl">
          <div className="mb-3 flex items-center justify-between">
            <div>
              <p className="font-display text-sm font-bold">Điều khiển demo</p>
              <p className="text-[10px] text-text-muted">
                Liên kết trực tiếp giường &amp; hồ sơ nội trú
              </p>
            </div>
            <Chip level="normal">
              <Clock aria-hidden="true" className="mr-1 h-3.5 w-3.5" /> Đồng hồ
              mô phỏng: {clockLabel}
            </Chip>
          </div>
          <p className="mb-2 text-xs font-bold text-text-secondary">
            Điền nhanh kịch bản sinh hiệu
          </p>
          <div className="grid grid-cols-2 gap-2">
            {[
              ["stable", "Ổn định"],
              ["yellow", "Cảnh báo vàng"],
              ["red", "Cảnh báo đỏ"],
              ["missing", "Thiếu chỉ số"],
              ["invalid", "Ngoài miền sinh lý"],
              ["oscillate", "Dao động trong khoảng vàng"],
              ["escalate", "Vàng → Đỏ"],
              ["retrigger", "Về bình thường rồi vi phạm lại"],
            ].map((item) => (
              <Button
                key={item[0]}
                variant="ghost"
                className={demoButton}
                onClick={() => fillScenario(item[0])}
              >
                {item[1]}
              </Button>
            ))}
          </div>
          <div className="my-4 border-t border-border-subtle" />
          <div className="flex items-center justify-between">
            <p className="text-xs font-bold text-text-secondary">
              Tua thời gian mô phỏng
            </p>
            <span className="text-xs text-amber-700">
              Chống trùng còn {Math.max(0, 15 - simulatedMinutes)} phút
            </span>
          </div>
          <div className="mt-2 flex gap-2">
            {[5, 10, 16].map((value) => (
              <Button
                key={value}
                variant="ghost"
                className={demoButton}
                onClick={() => addMinutes(value)}
              >
                +{value} phút
              </Button>
            ))}
          </div>
          <div className="my-4 border-t border-border-subtle" />
          <p className="mb-2 text-xs font-bold text-text-secondary">
            Mô phỏng SSE
          </p>
          <div className="grid grid-cols-2 gap-2">
            <Button
              variant="danger"
              className="!px-2.5 !py-1.5 text-left text-xs"
              onClick={onRed}
            >
              Đẩy cảnh báo đỏ (202A)
            </Button>
            <Button
              variant="ghost"
              className={`${demoButton} border-amber-200 bg-amber-50 text-amber-700`}
              onClick={onYellow}
            >
              Đẩy cảnh báo vàng (201B)
            </Button>
            <Button
              variant="ghost"
              className={demoButton}
              onClick={onDisconnect}
            >
              Ngắt kết nối SSE
            </Button>
            <Button
              variant="ghost"
              className={demoButton}
              disabled={connection !== "lost"}
              onClick={onReconnect}
            >
              Kết nối lại và đồng bộ
            </Button>
            <Button
              variant="ghost"
              className={`${demoButton} col-span-2`}
              onClick={onRefresh}
            >
              Mô phỏng token hết hạn (15 phút)
            </Button>
          </div>
          <div className="my-4 border-t border-border-subtle" />
          <div className="flex justify-end">
            <Button
              variant="danger"
              className="!px-2.5 !py-1.5 text-xs"
              onClick={onReset}
            >
              Đặt lại dữ liệu mock
            </Button>
          </div>
        </Card>
      )}
      <Button
        onClick={() => setOpen(!open)}
        className="flex items-center gap-2 shadow-lg"
      >
        <Activity aria-hidden="true" className="h-4 w-4" /> Điều khiển demo
        <span
          className={`transition-transform ${open ? "rotate-90" : "-rotate-90"}`}
        >
          <ChevronRight aria-hidden="true" className="h-4 w-4" />
        </span>
      </Button>
    </div>
  )
}

