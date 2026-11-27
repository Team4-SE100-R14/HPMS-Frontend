import { useMemo, useState } from "react"
import { useNavigate } from "react-router-dom"
import AuditLogPage from "@/components/admin/AuditLogPage"
import IdentityManagement from "@/components/admin/IdentityManagement"
import TopNav from "@/components/layout/TopNav"
import {
  ReportKpi,
  ReportPanel,
  type ReportKpiTone,
  TD,
  TH,
  TR_HOVER,
} from "@/components/reports/ReportParts"
import ReportsPage, { type ReportId } from "@/components/reports/ReportsPage"
import Button from "@/components/ui/Button"
import {
  Activity,
  AlertTriangle,
  Bed,
  FileText,
  Hospital,
  ShieldCheck,
  Stethoscope,
} from "@/components/ui/Icon"
import NamedIcon from "@/components/ui/NamedIcon"
import Pagination from "@/components/ui/Pagination"
import TextInput from "@/components/ui/TextInput"
import { PATHS } from "@/router/paths"
import type { AuthUser } from "@/types/account"
import { clearAuthSession, readAuthSession } from "@/utils/authSession"
import { DEMO_USERS } from "@/utils/demoUsers"
import { getLoginPathForRole } from "@/utils/session"

const CLINICS = [
  { name: "Nội tổng quát", capacity: 40, current: 38, doctors: 3, status: "critical" },
  { name: "Ngoại tổng quát", capacity: 35, current: 22, doctors: 2, status: "normal" },
  { name: "Nhi khoa", capacity: 40, current: 36, doctors: 2, status: "warning" },
  { name: "Tim mạch", capacity: 30, current: 15, doctors: 2, status: "normal" },
  { name: "Da liễu", capacity: 30, current: 28, doctors: 1, status: "warning" },
  { name: "Sản phụ khoa", capacity: 35, current: 12, doctors: 2, status: "normal" },
  { name: "Tai Mũi Họng", capacity: 25, current: 25, doctors: 1, status: "critical" },
  { name: "Mắt", capacity: 20, current: 8, doctors: 1, status: "normal" },
]

const BEDS = [
  { ward: "Nội A", total: 40, occupied: 37, available: 3 },
  { ward: "Nội B", total: 40, occupied: 32, available: 8 },
  { ward: "Ngoại A", total: 35, occupied: 28, available: 7 },
  { ward: "Ngoại B", total: 35, occupied: 20, available: 15 },
  { ward: "Nhi", total: 30, occupied: 25, available: 5 },
  { ward: "ICU", total: 12, occupied: 11, available: 1 },
  { ward: "Hồi sức", total: 8, occupied: 7, available: 1 },
  { ward: "Sản", total: 25, occupied: 18, available: 7 },
]

const SHIFTS = [
  { name: "BS. Nguyễn Minh Tuấn", dept: "Nội tổng quát", shift: "Sáng 07:00–12:00", status: "on" },
  { name: "BS. Vũ Công Thành", dept: "Ngoại tổng quát", shift: "Sáng 07:00–12:00", status: "on" },
  { name: "BS. Lê Thị Hương", dept: "Nhi khoa", shift: "Sáng 07:00–12:00", status: "on" },
  { name: "BS. Phạm Quốc Anh", dept: "Tim mạch", shift: "Chiều 13:00–18:00", status: "off" },
  { name: "BS. Hoàng Thị Yến", dept: "Da liễu", shift: "Chiều 13:00–18:00", status: "off" },
  { name: "BS. Đinh Văn Trung", dept: "ICU", shift: "Trực đêm 18:00–07:00", status: "off" },
]

const FORMULARY_LIST = [
  { name: "Amoxicillin 500mg", group: "Kháng sinh", unit: "Viên", stock: 2400, ok: true },
  { name: "Metformin 500mg", group: "Tiểu đường", unit: "Viên", stock: 800, ok: true },
  { name: "Amlodipine 5mg", group: "Tim mạch", unit: "Viên", stock: 120, ok: false },
  { name: "Pantoprazole 40mg", group: "Tiêu hóa", unit: "Ống/Lọ", stock: 450, ok: true },
  { name: "Ceftriaxone 1g", group: "Kháng sinh", unit: "Lọ tiêm", stock: 60, ok: false },
  { name: "Salbutamol 2.5mg", group: "Hô hấp", unit: "Ống khí dung", stock: 200, ok: true },
]

type AdminGroupId = "operations" | "governance" | "analytics"
type AdminTabId =
  | "clinics"
  | "beds"
  | "shifts"
  | "formulary"
  | "accounts"
  | "audit"
  | ReportId

interface NavGroupConfig {
  id: AdminGroupId
  label: string
  description: string
  icon: typeof Hospital
  items: ReadonlyArray<{ id: AdminTabId; label: string; code?: string }>
}

const ADMIN_GROUPS: readonly NavGroupConfig[] = [
  {
    id: "operations",
    label: "Vận hành bệnh viện",
    description: "Theo dõi hàng đợi khám, giường bệnh, ca trực và kho thuốc",
    icon: Hospital,
    items: [
      { id: "clinics", label: "Hàng đợi phòng khám" },
      { id: "beds", label: "Công suất giường bệnh" },
      { id: "shifts", label: "Ca trực bác sĩ" },
      { id: "formulary", label: "Danh mục thuốc" },
    ],
  },
  {
    id: "governance",
    label: "Nhân sự & Bảo mật",
    description: "Quản trị tài khoản y tế, phân quyền và nhật ký kiểm toán",
    icon: ShieldCheck,
    items: [
      { id: "accounts", label: "Tài khoản bệnh viện" },
      { id: "audit", label: "Nhật ký kiểm toán", code: "RPT-05" },
    ],
  },
  {
    id: "analytics",
    label: "Báo cáo & Phân tích",
    description: "Thống kê tiếp nhận, công suất giường, ICD-10 và an toàn thuốc",
    icon: FileText,
    items: [
      { id: "rpt01", label: "Tiếp nhận & Lượng BN", code: "RPT-01" },
      { id: "rpt02", label: "Giường bệnh & Công suất", code: "RPT-02" },
      { id: "rpt03", label: "Mô hình bệnh tật", code: "RPT-03" },
      { id: "rpt06", label: "An toàn dùng thuốc", code: "RPT-06" },
    ],
  },
]

function isReportTab(tab: AdminTabId): tab is ReportId {
  return tab === "rpt01" || tab === "rpt02" || tab === "rpt03" || tab === "rpt06"
}

export default function AdminDashboardPage() {
  const navigate = useNavigate()
  const sessionUser = readAuthSession()
  const user: AuthUser =
    sessionUser && sessionUser.role === "admin"
      ? sessionUser
      : DEMO_USERS.admin.user

  const onLogout = () => {
    clearAuthSession()
    navigate(getLoginPathForRole(user.role), { replace: true })
  }

  const [tab, setTab] = useState<AdminTabId>("clinics")
  const [clinicPage, setClinicPage] = useState(1)
  const [clinicPageSize, setClinicPageSize] = useState(4)

  const [bedPage, setBedPage] = useState(1)
  const [bedPageSize, setBedPageSize] = useState(4)

  const [shiftPage, setShiftPage] = useState(1)
  const [shiftPageSize, setShiftPageSize] = useState(4)

  const [drugPage, setDrugPage] = useState(1)
  const [drugPageSize, setDrugPageSize] = useState(4)
  const [drugSearch, setDrugSearch] = useState("")

  const activeGroup = useMemo(
    () =>
      ADMIN_GROUPS.find((g) => g.items.some((item) => item.id === tab)) ??
      ADMIN_GROUPS[0],
    [tab],
  )

  const filteredDrugs = useMemo(() => {
    const q = drugSearch.trim().toLowerCase()
    if (!q) return FORMULARY_LIST
    return FORMULARY_LIST.filter(
      (d) =>
        d.name.toLowerCase().includes(q) || d.group.toLowerCase().includes(q),
    )
  }, [drugSearch])

  const totalClinicPages = Math.max(1, Math.ceil(CLINICS.length / clinicPageSize))
  const paginatedClinics = useMemo(
    () =>
      CLINICS.slice(
        (clinicPage - 1) * clinicPageSize,
        clinicPage * clinicPageSize,
      ),
    [clinicPage, clinicPageSize],
  )

  const totalBedPages = Math.max(1, Math.ceil(BEDS.length / bedPageSize))
  const paginatedBeds = useMemo(
    () => BEDS.slice((bedPage - 1) * bedPageSize, bedPage * bedPageSize),
    [bedPage, bedPageSize],
  )

  const totalShiftPages = Math.max(1, Math.ceil(SHIFTS.length / shiftPageSize))
  const paginatedShifts = useMemo(
    () =>
      SHIFTS.slice((shiftPage - 1) * shiftPageSize, shiftPage * shiftPageSize),
    [shiftPage, shiftPageSize],
  )

  const totalDrugPages = Math.max(
    1,
    Math.ceil(filteredDrugs.length / drugPageSize),
  )
  const paginatedDrugs = useMemo(
    () =>
      filteredDrugs.slice((drugPage - 1) * drugPageSize, drugPage * drugPageSize),
    [filteredDrugs, drugPage, drugPageSize],
  )

  const getLoadColor = (current: number, capacity: number) => {
    const pct = current / capacity
    if (pct >= 0.95) return "bg-sptt-red-border"
    if (pct >= 0.85) return "bg-sptt-yellow-border"
    return "bg-sptt-stable-border"
  }

  const totalBeds = BEDS.reduce((a, b) => a + b.total, 0)
  const occupiedBeds = BEDS.reduce((a, b) => a + b.occupied, 0)

  const operationKpis: Array<{
    label: string
    value: string
    sub: string
    targetTab: AdminTabId
    icon: typeof Activity
    tone: ReportKpiTone
    tooltip: string
  }> = [
    {
      label: "Tổng lượt khám hôm nay",
      value: "312",
      sub: "+18 so với hôm qua",
      targetTab: "clinics",
      icon: Activity,
      tone: "blue",
      tooltip:
        "Tổng số lượt khám bệnh đã được tiếp đón và kích hoạt trên toàn viện từ 00:00 hôm nay",
    },
    {
      label: "Công suất giường",
      value: `${Math.round((occupiedBeds / totalBeds) * 100)}%`,
      sub: `${occupiedBeds}/${totalBeds} giường đang dùng`,
      targetTab: "beds",
      icon: Bed,
      tone: "amber",
      tooltip:
        "Tỷ lệ số giường bệnh đang điều trị trên tổng số giường khả dụng toàn viện",
    },
    {
      label: "Phòng khám quá tải",
      value: "2",
      sub: "≥ 95% công suất thiết kế",
      targetTab: "clinics",
      icon: AlertTriangle,
      tone: "red",
      tooltip:
        "Số phòng khám đạt hoặc vượt ngưỡng cảnh báo tải >= 95% công suất thiết kế",
    },
    {
      label: "Bác sĩ đang trực",
      value: "3",
      sub: "6 ca phân công trong ngày",
      targetTab: "shifts",
      icon: Stethoscope,
      tone: "green",
      tooltip:
        "Số lượng bác sĩ đang trong ca trực hoạt động (Active Shift) tính theo phân ca trực nhật",
    },
  ]

  return (
    <div className="flex min-h-screen flex-col bg-canvas text-text-primary">
      <TopNav
        user={user}
        onLogout={onLogout}
        title="Quản trị bệnh viện"
        securityControls={{
          openStaffDirectory: () => navigate(PATHS.ADMIN.STAFF_MFA),
        }}
      />

      {/* Sticky grouped Admin navigation directly under TopNav */}
      <nav
        aria-label="Điều hướng Quản trị bệnh viện"
        className="sticky top-14 z-[var(--z-sticky)] border-b border-border-subtle bg-surface/95 shadow-clinical-xs backdrop-blur-md"
      >
        <div className="mx-auto w-full max-w-7xl px-4 lg:px-6">
          <div className="flex flex-wrap items-center justify-between gap-3 py-2.5">
            <div className="flex flex-wrap items-center gap-1.5">
              {ADMIN_GROUPS.map((group) => {
                const GroupIcon = group.icon
                const isActive = activeGroup.id === group.id
                return (
                  <button
                    key={group.id}
                    type="button"
                    onClick={() => setTab(group.items[0].id)}
                    className={`inline-flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-1.5 font-heading text-xs font-bold transition-all duration-150 ${
                      isActive
                        ? "border-brand-primary/40 bg-brand-surface text-brand-deep shadow-clinical-xs"
                        : "border-transparent bg-subsurface/60 text-text-secondary hover:bg-subsurface hover:text-text-primary"
                    }`}
                  >
                    <GroupIcon aria-hidden="true" className="size-3.5" />
                    <span>{group.label}</span>
                    <span
                      className={`rounded-full px-1.5 py-0.2 font-mono text-[10px] ${
                        isActive
                          ? "bg-brand-primary text-surface"
                          : "bg-surface text-text-muted"
                      }`}
                    >
                      {group.items.length}
                    </span>
                  </button>
                )
              })}
            </div>
            <div className="hidden text-xs text-text-muted xl:block">
              {activeGroup.description}
            </div>
          </div>

          <div
            className="flex gap-1 overflow-x-auto border-t border-border-subtle/70 pt-1"
            role="tablist"
            aria-label={activeGroup.label}
          >
            {activeGroup.items.map((item) => {
              const isSelected = tab === item.id
              return (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  onClick={() => setTab(item.id)}
                  className={`inline-flex shrink-0 cursor-pointer items-center gap-1.5 border-b-2 px-3.5 py-2 font-heading text-xs font-semibold transition-all duration-150 sm:text-sm ${
                    isSelected
                      ? "border-brand-primary text-brand-deep"
                      : "border-transparent text-text-muted hover:border-border-strong hover:text-text-primary"
                  }`}
                >
                  <span>{item.label}</span>
                  {item.code && (
                    <span
                      className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-bold ${
                        isSelected
                          ? "bg-brand-surface text-brand-deep"
                          : "bg-subsurface text-text-muted"
                      }`}
                    >
                      {item.code}
                    </span>
                  )}
                </button>
              )
            })}
          </div>
        </div>
      </nav>

      <main className="mx-auto w-full max-w-7xl flex-1 space-y-6 p-4 lg:p-6">
        {/* Group 1: Operations KPI cards (placed cleanly below sticky nav) */}
        {activeGroup.id === "operations" && (
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {operationKpis.map((s) => {
              const KpiIcon = s.icon
              return (
                <ReportKpi
                  key={s.label}
                  compact
                  label={s.label}
                  value={s.value}
                  note={s.sub}
                  tone={s.tone}
                  tooltip={s.tooltip}
                  onClick={() => setTab(s.targetTab)}
                  icon={<KpiIcon aria-hidden="true" className="size-4" />}
                />
              )
            })}
          </div>
        )}

        {/* Clinics Table */}
        {tab === "clinics" && (
          <ReportPanel
            title="Tình trạng tải phòng khám theo chuyên khoa"
            subtitle="Di chuột lên từng dòng hoặc từng cột để phóng đại đối chiếu chỉ số công suất."
            actions={
              <span className="rounded-full bg-brand-surface px-3 py-1 font-mono text-xs font-semibold text-brand-deep">
                {CLINICS.length} phòng khám
              </span>
            }
          >
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-subsurface">
                  {[
                    "Phòng khám / Chuyên khoa",
                    "Hiện tại / Công suất",
                    "Tỷ lệ tải",
                    "Bác sĩ trực",
                    "Trạng thái",
                  ].map((h) => (
                    <th key={h} className={TH}>
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {paginatedClinics.map((c) => {
                  const pct = Math.round((c.current / c.capacity) * 100)
                  return (
                    <tr key={c.name} className={`group ${TR_HOVER}`}>
                      <td className={`${TD} font-medium text-text-primary`}>
                        {c.name}
                      </td>
                      <td className={`${TD} font-mono text-text-secondary`}>
                        <strong className="text-text-primary">{c.current}</strong>{" "}
                        / {c.capacity}
                      </td>
                      <td className={TD}>
                        <div className="flex items-center gap-2.5">
                          <div className="h-2.5 w-28 overflow-hidden rounded-full bg-subsurface">
                            <div
                              className={`admin-bar-fill h-full rounded-full group-hover:scale-y-125 group-hover:brightness-110 ${getLoadColor(c.current, c.capacity)}`}
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                          <span className="font-mono text-xs font-semibold tabular-nums text-text-muted group-hover:text-brand-deep">
                            {pct}%
                          </span>
                        </div>
                      </td>
                      <td className={`${TD} font-mono text-xs text-text-secondary`}>
                        {c.doctors} bác sĩ
                      </td>
                      <td className={TD}>
                        {c.status === "critical" ? (
                          <span className="inline-flex items-center gap-1 rounded-full border border-sptt-red-border/50 bg-sptt-red-bg px-2.5 py-0.5 font-heading text-xs font-semibold text-sptt-red">
                            Quá tải
                          </span>
                        ) : c.status === "warning" ? (
                          <span className="inline-flex items-center gap-1 rounded-full border border-sptt-yellow-border/50 bg-sptt-yellow-bg px-2.5 py-0.5 font-heading text-xs font-semibold text-sptt-yellow">
                            Cảnh báo
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-full border border-sptt-stable-border/50 bg-sptt-stable-bg px-2.5 py-0.5 font-heading text-xs font-semibold text-sptt-stable">
                            Bình thường
                          </span>
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
            <Pagination
              currentPage={clinicPage}
              totalPages={totalClinicPages}
              totalItems={CLINICS.length}
              pageSize={clinicPageSize}
              onPageChange={setClinicPage}
              onPageSizeChange={(size) => {
                setClinicPageSize(size)
                setClinicPage(1)
              }}
              pageSizeOptions={[2, 4, 8]}
              itemLabel="phòng khám"
            />
          </ReportPanel>
        )}

        {/* Beds */}
        {tab === "beds" && (
          <ReportPanel
            title="Phân bổ & Công suất giường bệnh theo khu vực"
            subtitle="Theo dõi nhanh giường trống tại các khu nội trú và hồi sức cấp cứu."
            actions={
              <span className="rounded-full bg-brand-surface px-3 py-1 font-mono text-xs font-semibold text-brand-deep">
                {occupiedBeds}/{totalBeds} giường đang dùng
              </span>
            }
          >
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-subsurface">
                  {[
                    "Khoa / Phòng",
                    "Tổng giường",
                    "Đang dùng",
                    "Còn trống",
                    "Công suất",
                  ].map((h) => (
                    <th key={h} className={TH}>
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {paginatedBeds.map((b) => {
                  const pct = Math.round((b.occupied / b.total) * 100)
                  return (
                    <tr key={b.ward} className={`group ${TR_HOVER}`}>
                      <td className={`${TD} font-medium text-text-primary`}>
                        {b.ward}
                      </td>
                      <td className={`${TD} font-mono text-text-secondary`}>
                        {b.total}
                      </td>
                      <td className={`${TD} font-mono text-text-secondary`}>
                        {b.occupied}
                      </td>
                      <td className={`${TD} font-mono`}>
                        <span
                          className={
                            b.available <= 2
                              ? "font-bold text-sptt-red"
                              : "font-semibold text-sptt-stable"
                          }
                        >
                          {b.available}
                        </span>
                      </td>
                      <td className={TD}>
                        <div className="flex items-center gap-2.5">
                          <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-subsurface">
                            <div
                              className={`admin-bar-fill h-full rounded-full group-hover:scale-y-125 group-hover:brightness-110 ${getLoadColor(b.occupied, b.total)}`}
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                          <span className="w-10 font-mono text-xs font-semibold tabular-nums text-text-muted group-hover:text-brand-deep">
                            {pct}%
                          </span>
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
            <Pagination
              currentPage={bedPage}
              totalPages={totalBedPages}
              totalItems={BEDS.length}
              pageSize={bedPageSize}
              onPageChange={setBedPage}
              onPageSizeChange={(size) => {
                setBedPageSize(size)
                setBedPage(1)
              }}
              pageSizeOptions={[2, 4, 8]}
              itemLabel="khoa"
            />
          </ReportPanel>
        )}

        {/* Shifts */}
        {tab === "shifts" && (
          <ReportPanel
            title="Lịch trực bác sĩ trong ngày"
            subtitle="Phân công ca sáng, ca chiều và trực đêm theo khoa lâm sàng."
            actions={
              <Button size="sm" variant="primary">
                + Thêm ca trực
              </Button>
            }
          >
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-subsurface">
                  {["Bác sĩ", "Chuyên khoa", "Ca trực", "Trạng thái"].map((h) => (
                    <th key={h} className={TH}>
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {paginatedShifts.map((s) => (
                  <tr key={s.name} className={TR_HOVER}>
                    <td className={`${TD} font-medium text-text-primary`}>
                      {s.name}
                    </td>
                    <td className={`${TD} text-text-secondary`}>{s.dept}</td>
                    <td className={`${TD} font-mono text-xs text-text-secondary`}>
                      {s.shift}
                    </td>
                    <td className={TD}>
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 font-heading text-xs font-semibold ${
                          s.status === "on"
                            ? "border-sptt-stable-border/40 bg-sptt-stable-bg text-sptt-stable"
                            : "border-border-strong bg-subsurface text-text-muted"
                        }`}
                      >
                        <span
                          className={`size-1.5 rounded-full ${
                            s.status === "on"
                              ? "bg-sptt-stable-border"
                              : "bg-border-strong"
                          }`}
                        />
                        {s.status === "on" ? "Đang trực" : "Chờ ca"}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <Pagination
              currentPage={shiftPage}
              totalPages={totalShiftPages}
              totalItems={SHIFTS.length}
              pageSize={shiftPageSize}
              onPageChange={setShiftPage}
              onPageSizeChange={(size) => {
                setShiftPageSize(size)
                setShiftPage(1)
              }}
              pageSizeOptions={[2, 4, 8]}
              itemLabel="ca trực"
            />
          </ReportPanel>
        )}

        {/* Formulary */}
        {tab === "formulary" && (
          <ReportPanel
            title="Danh mục thuốc bệnh viện"
            subtitle="Kiểm soát hoạt chất, đơn vị tính và cảnh báo tồn kho tối thiểu."
            actions={
              <div className="flex flex-wrap items-center gap-2">
                <TextInput
                  className="w-48 py-1.5 text-xs"
                  placeholder="Tìm thuốc..."
                  value={drugSearch}
                  onChange={(e) => {
                    setDrugSearch(e.target.value)
                    setDrugPage(1)
                  }}
                />
                <Button size="sm" variant="primary">
                  + Thêm thuốc
                </Button>
              </div>
            }
          >
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-subsurface">
                  {[
                    "Tên hoạt chất",
                    "Nhóm thuốc",
                    "Đơn vị",
                    "Tồn kho",
                    "Trạng thái",
                  ].map((h) => (
                    <th key={h} className={TH}>
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {paginatedDrugs.map((d) => (
                  <tr key={d.name} className={TR_HOVER}>
                    <td className={`${TD} font-medium text-text-primary`}>
                      {d.name}
                    </td>
                    <td className={`${TD} text-xs text-text-secondary`}>
                      {d.group}
                    </td>
                    <td className={`${TD} text-xs text-text-secondary`}>
                      {d.unit}
                    </td>
                    <td className={`${TD} font-mono text-sm text-text-primary`}>
                      {d.stock.toLocaleString()}
                    </td>
                    <td className={TD}>
                      <span
                        className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 font-heading text-xs font-semibold ${
                          d.ok
                            ? "border-sptt-stable-border/40 bg-sptt-stable-bg text-sptt-stable"
                            : "border-sptt-red-border/40 bg-sptt-red-bg text-sptt-red"
                        }`}
                      >
                        {d.ok ? (
                          <>
                            <NamedIcon name="check" className="size-3.5" />
                            Đủ hàng
                          </>
                        ) : (
                          <>
                            <NamedIcon name="alert" className="size-3.5" />
                            Sắp hết
                          </>
                        )}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <Pagination
              currentPage={drugPage}
              totalPages={totalDrugPages}
              totalItems={filteredDrugs.length}
              pageSize={drugPageSize}
              onPageChange={setDrugPage}
              onPageSizeChange={(size) => {
                setDrugPageSize(size)
                setDrugPage(1)
              }}
              pageSizeOptions={[2, 4, 8]}
              itemLabel="thuốc"
            />
          </ReportPanel>
        )}

        {tab === "accounts" && <IdentityManagement currentUser={user} />}
        {tab === "audit" && <AuditLogPage />}
        {isReportTab(tab) && (
          <ReportsPage
            user={user}
            activeReport={tab}
            onSelectReport={(id) => setTab(id)}
            hideTabs
          />
        )}
      </main>
    </div>
  )
}
