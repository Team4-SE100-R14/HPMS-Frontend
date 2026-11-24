import { useCallback, useState } from "react"
import { Link, useNavigate } from "react-router-dom"
import UnifiedInpatientWorkspace, {
  type UnifiedWorkspaceTab,
} from "@/components/inpatient/UnifiedInpatientWorkspace"
import type { WardWorkspaceStatus } from "@/components/inpatient/inpatientVitals"
import { TopNav } from "@/components/layout/TopNav"
import Button from "@/components/ui/Button"
import { Bed, Bell, ClipboardList, List, Volume2 } from "@/components/ui/Icon"
import { PATHS } from "@/router/paths"
import type { AuthUser } from "@/types/account"
import { clearAuthSession, readAuthSession } from "@/utils/authSession"
import { getLoginPathForRole } from "@/utils/session"

const FALLBACK_NURSE: AuthUser = {
  id: "NV-26-012",
  name: "ĐD. Phạm Thị Lan",
  role: "nurse",
  department: "Khoa Nội tổng quát",
}

const NURSE_NAV_ITEMS: {
  tab: UnifiedWorkspaceTab
  label: string
  icon: typeof Bed
}[] = [
  { tab: "beds", label: "Bảng giường bệnh", icon: Bed },
  { tab: "waiting", label: "Nội trú & xếp giường", icon: ClipboardList },
  { tab: "alerts", label: "Cảnh báo sinh hiệu", icon: List },
]

export default function NurseDashboardPage() {
  const navigate = useNavigate()
  const sessionUser = readAuthSession()
  const user: AuthUser =
    sessionUser && sessionUser.role === "nurse" ? sessionUser : FALLBACK_NURSE

  const [activeTab, setActiveTab] = useState<UnifiedWorkspaceTab>("beds")
  const [soundEnabled, setSoundEnabled] = useState(true)
  const [wardStatus, setWardStatus] = useState<WardWorkspaceStatus>({
    connectionLabel: "Đang kết nối trực tiếp",
    connectionProblem: false,
    unread: 2,
    bellShake: false,
  })

  const updateWardStatus = useCallback((status: WardWorkspaceStatus) => {
    setWardStatus(status)
  }, [])

  const onLogout = () => {
    clearAuthSession()
    navigate(getLoginPathForRole(user.role), { replace: true })
  }

  return (
    <div className="min-h-screen bg-canvas text-text-primary">
      <TopNav
        user={user}
        onLogout={onLogout}
        title="Không gian Điều dưỡng"
        actions={
          <div className="ml-auto hidden items-center gap-2 xl:flex">
            <span
              className={`inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-semibold ${
                wardStatus.connectionProblem
                  ? "border-warning/30 bg-warning-bg text-warning"
                  : "border-normal/20 bg-normal-bg text-normal"
              }`}
            >
              <span
                className={`h-2 w-2 rounded-full ${
                  wardStatus.connectionProblem
                    ? "bg-warning"
                    : "animate-pulse bg-normal"
                }`}
              />
              {wardStatus.connectionLabel}
            </span>
            <Button
              variant="ghost"
              className="flex items-center gap-2 border border-border-subtle px-3 py-1.5"
              onClick={() => setSoundEnabled((enabled) => !enabled)}
            >
              <span className={wardStatus.bellShake ? "animate-bell" : ""}>
                {soundEnabled ? (
                  <Volume2 aria-hidden="true" className="h-4 w-4" />
                ) : (
                  <Bell aria-hidden="true" className="h-4 w-4" />
                )}
              </span>
              Âm báo: {soundEnabled ? "Bật" : "Tắt"}
            </Button>
            <button
              type="button"
              onClick={() => setActiveTab("alerts")}
              className="cursor-pointer rounded-full border border-border-subtle bg-subsurface px-3 py-1.5 text-xs font-semibold text-text-secondary transition-colors hover:border-brand-primary hover:bg-brand-surface hover:text-brand-deep"
            >
              Cảnh báo chưa xác nhận: {wardStatus.unread}
            </button>
          </div>
        }
      />

      <div className="flex min-h-[calc(100vh-3.5rem)]">
        <aside className="sticky top-14 hidden h-[calc(100vh-3.5rem)] w-60 shrink-0 self-start overflow-y-auto border-r border-border-subtle bg-surface p-4 lg:block">
          <div className="mb-5 rounded-lg bg-brand-surface p-3">
            <div className="text-xs font-semibold text-brand-deep">
              KHOA PHỤ TRÁCH
            </div>
            <div className="mt-1 text-sm font-semibold text-text-primary">
              {user.department || "Khoa Nội tổng hợp"}
            </div>
          </div>

          <nav className="space-y-1" aria-label="Điều hướng Điều dưỡng">
            {NURSE_NAV_ITEMS.map((item) => {
              const active = activeTab === item.tab
              return (
                <Button
                  key={item.tab}
                  variant="ghost"
                  onClick={() => setActiveTab(item.tab)}
                  aria-current={active ? "page" : undefined}
                  className={`flex w-full items-center justify-start gap-3 text-left ${
                    active ? "bg-brand-surface text-brand-deep" : ""
                  }`}
                >
                  <item.icon aria-hidden="true" className="h-5 w-5 shrink-0" />
                  <span className="min-w-0 flex-1">{item.label}</span>
                  {item.tab === "alerts" && wardStatus.unread > 0 && (
                    <span className="rounded-full bg-critical px-2 py-0.5 text-xs text-surface">
                      {wardStatus.unread}
                    </span>
                  )}
                </Button>
              )
            })}
          </nav>

          <div className="mt-8 border-t border-border-subtle pt-4">
            <p className="mb-2 px-3 text-xs font-semibold uppercase tracking-wider text-text-muted">
              Bảo mật
            </p>
            <Link
              to={PATHS.ACCOUNT.SECURITY}
              className="block rounded-lg px-3 py-2 text-sm font-semibold text-text-secondary hover:bg-subsurface"
            >
              MFA &amp; mã khôi phục
            </Link>
            <Link
              to={PATHS.AUTH.AUTHENTICATOR_SETUP}
              className="block rounded-lg px-3 py-2 text-sm font-semibold text-text-secondary hover:bg-subsurface"
            >
              Thiết lập Authenticator
            </Link>
          </div>
        </aside>

        <div className="min-w-0 flex-1">
          <div className="border-b border-border-subtle bg-surface p-3 lg:hidden">
            <div className="grid grid-cols-3 gap-2">
              {NURSE_NAV_ITEMS.map((item) => {
                const active = activeTab === item.tab
                return (
                  <Button
                    key={item.tab}
                    variant="ghost"
                    className={`flex items-center justify-center gap-2 px-2 text-xs ${
                      active ? "bg-brand-surface text-brand-deep" : ""
                    }`}
                    onClick={() => setActiveTab(item.tab)}
                  >
                    <item.icon aria-hidden="true" className="h-4 w-4 shrink-0" />
                    <span className="truncate">{item.label}</span>
                    {item.tab === "alerts" && wardStatus.unread > 0 && (
                      <span className="rounded-full bg-critical px-1.5 py-0.5 text-xs text-surface">
                        {wardStatus.unread}
                      </span>
                    )}
                  </Button>
                )
              })}
            </div>
          </div>

          <UnifiedInpatientWorkspace
            user={user}
            activeTab={activeTab}
            onTabChange={setActiveTab}
            soundEnabled={soundEnabled}
            onStatusChange={updateWardStatus}
          />
        </div>
      </div>
    </div>
  )
}
