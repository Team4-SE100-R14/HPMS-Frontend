import { useMemo, useState } from "react"
import { useNavigate } from "react-router-dom"
import AdminOverviewPanel from "@/components/admin/AdminOverviewPanel"
import AuditLogPage from "@/components/admin/AuditLogPage"
import DepartmentManagement from "@/components/admin/DepartmentManagement"
import IdentityManagement from "@/components/admin/IdentityManagement"
import TopNav from "@/components/layout/TopNav"
import ReportsPage, { type ReportId } from "@/components/reports/ReportsPage"
import { FileText, Hospital, ShieldCheck } from "@/components/ui/Icon"
import { useAuth } from "@/hooks/useAuth"
import { PATHS } from "@/router/paths"
import { getLoginPathForRole } from "@/utils/session"

type AdminGroupId = "overview" | "governance" | "analytics"
type AdminTabId = "overview" | "accounts" | "departments" | "audit" | ReportId

interface NavGroupConfig {
  id: AdminGroupId
  label: string
  icon: typeof Hospital
  items: ReadonlyArray<{ id: AdminTabId; label: string }>
}

const ADMIN_GROUPS: readonly NavGroupConfig[] = [
  {
    id: "overview",
    label: "Tổng quan",
    icon: Hospital,
    items: [{ id: "overview", label: "Tổng quan" }],
  },
  {
    id: "governance",
    label: "Nhân sự & Bảo mật",
    icon: ShieldCheck,
    items: [
      { id: "accounts", label: "Tài khoản" },
      { id: "departments", label: "Khoa / Phòng" },
      { id: "audit", label: "Nhật ký kiểm toán" },
    ],
  },
  {
    id: "analytics",
    label: "Báo cáo",
    icon: FileText,
    items: [
      { id: "rpt01", label: "Lượng bệnh nhân" },
      { id: "rpt02", label: "Công suất giường" },
      { id: "rpt03", label: "Bệnh tật ICD-10" },
      { id: "rpt06", label: "An toàn dùng thuốc" },
      { id: "rpt07", label: "Báo cáo AI" },
    ],
  },
]

function isReportTab(tab: AdminTabId): tab is ReportId {
  return (
    tab === "rpt01" ||
    tab === "rpt02" ||
    tab === "rpt03" ||
    tab === "rpt06" ||
    tab === "rpt07"
  )
}

export default function AdminDashboardPage() {
  const navigate = useNavigate()
  const { user, logout } = useAuth()

  const onLogout = async () => {
    try {
      await logout()
      navigate(getLoginPathForRole(user?.role ?? "admin"), { replace: true })
    } catch {
      // AuthProvider displays the error toast when server logout confirmation fails.
    }
  }

  const [tab, setTab] = useState<AdminTabId>("overview")

  const activeGroup = useMemo(
    () =>
      ADMIN_GROUPS.find((g) => g.items.some((item) => item.id === tab)) ??
      ADMIN_GROUPS[0],
    [tab],
  )

  if (!user || user.role !== "admin") return null

  return (
    <div className="flex min-h-screen flex-col bg-canvas text-text-primary">
      <TopNav
        user={user}
        onLogout={onLogout}
        title="Quản trị"
        securityControls={{
          openStaffDirectory: () => navigate(PATHS.ADMIN.STAFF_MFA),
        }}
      />

      <nav
        aria-label="Điều hướng quản trị"
        className="sticky top-14 z-[var(--z-sticky)] border-b border-border-subtle bg-surface/95 shadow-clinical-xs backdrop-blur-md"
      >
        <div className="mx-auto w-full max-w-7xl px-4 lg:px-6">
          <div className="flex flex-wrap items-center gap-1.5 py-2.5">
            {ADMIN_GROUPS.map((group) => {
              const GroupIcon = group.icon
              const isActive = activeGroup.id === group.id
              return (
                <button
                  key={group.id}
                  type="button"
                  onClick={() => setTab(group.items[0].id)}
                  className={`inline-flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-1.5 font-heading text-xs font-bold transition-colors duration-150 ${
                    isActive
                      ? "border-brand-primary/40 bg-brand-surface text-brand-deep shadow-clinical-xs"
                      : "border-transparent bg-subsurface/60 text-text-secondary hover:bg-subsurface hover:text-text-primary"
                  }`}
                >
                  <GroupIcon aria-hidden="true" className="size-3.5" />
                  <span>{group.label}</span>
                  {group.items.length > 1 && (
                    <span
                      className={`rounded-full px-1.5 py-0.2 font-mono text-[10px] ${
                        isActive
                          ? "bg-brand-primary text-surface"
                          : "bg-surface text-text-muted"
                      }`}
                    >
                      {group.items.length}
                    </span>
                  )}
                </button>
              )
            })}
          </div>

          {activeGroup.items.length > 1 && (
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
                    className={`inline-flex shrink-0 cursor-pointer items-center gap-1.5 border-b-2 px-3.5 py-2 font-heading text-xs font-semibold transition-colors duration-150 sm:text-sm ${
                      isSelected
                        ? "border-brand-primary text-brand-deep"
                        : "border-transparent text-text-muted hover:border-border-strong hover:text-text-primary"
                    }`}
                  >
                    <span>{item.label}</span>
                  </button>
                )
              })}
            </div>
          )}
        </div>
      </nav>

      <main className="mx-auto w-full max-w-7xl flex-1 space-y-6 p-4 lg:p-6">
        {tab === "overview" && (
          <AdminOverviewPanel onNavigateTab={(next) => setTab(next)} />
        )}
        {tab === "accounts" && <IdentityManagement currentUser={user} />}
        {tab === "departments" && <DepartmentManagement />}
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
