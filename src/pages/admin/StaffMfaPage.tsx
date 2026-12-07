import { useMemo, useState } from "react"
import { useNavigate } from "react-router-dom"
import AdminMfaResetModal from "@/components/admin/AdminMfaResetModal"
import TopNav from "@/components/layout/TopNav"
import { SecurityAlert } from "@/components/security/SecurityDialog"
import Button from "@/components/ui/Button"
import Pagination from "@/components/ui/Pagination"
import { useAuth } from "@/hooks/useAuth"
import useMfaRegistry from "@/hooks/useMfaRegistry"
import { PATHS } from "@/router/paths"
import type { AuthUser } from "@/types/account"
import { DEMO_USERS } from "@/utils/demoUsers"
import {
  availableCodes,
  readMfaState,
  type StaffAccount,
} from "@/utils/mfaLifecycle"
import { getLoginPathForRole } from "@/utils/session"

const STAFF_LIST: StaffAccount[] = Object.entries(DEMO_USERS)
  .filter(([, entry]) => entry.user.role !== "patient")
  .map(([username, entry]) => ({
    user: entry.user,
    username,
    employeeId: entry.user.id,
    department:
      entry.user.id === "NV-26-004"
        ? "Cấp cứu & Triage"
        : entry.user.department || "Chưa phân khoa",
  }))
  .sort(
    (a, b) =>
      Number(b.user.id === "NV-26-004") - Number(a.user.id === "NV-26-004"),
  )

const ROLE_LABELS: Record<string, string> = {
  admin: "Quản trị viên",
  physician: "Bác sĩ",
  nurse: "Điều dưỡng",
  paraclinical_tech: "KTV Cận lâm sàng",
  receptionist: "Tiếp đón",
}

export function StaffMfaPage() {
  const navigate = useNavigate()
  const { user: sessionUser, logout } = useAuth()
  const user: AuthUser =
    sessionUser && sessionUser.role === "admin"
      ? sessionUser
      : DEMO_USERS.admin.user

  const registry = useMfaRegistry()
  const [target, setTarget] = useState<StaffAccount | null>(null)
  const [notice, setNotice] = useState("")
  const [query, setQuery] = useState("")
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(5)

  const list = useMemo(() => {
    return STAFF_LIST.filter((account) =>
      `${account.user.name} ${account.username} ${account.employeeId}`
        .toLocaleLowerCase("vi")
        .includes(query.toLocaleLowerCase("vi")),
    )
  }, [query])

  const totalPages = Math.max(1, Math.ceil(list.length / pageSize))
  const paginatedList = useMemo(() => {
    const start = (page - 1) * pageSize
    return list.slice(start, start + pageSize)
  }, [list, page, pageSize])

  if (user.role !== "admin") return null

  const onLogout = async () => {
    try {
      await logout()
      navigate(getLoginPathForRole(user.role), { replace: true })
    } catch {
      // AuthProvider displays the error toast when server logout confirmation fails.
    }
  }

  const onHome = () => {
    navigate(PATHS.DASHBOARD.ADMIN)
  }

  return (
    <div className="min-h-screen bg-canvas">
      <TopNav
        user={user}
        onLogout={onLogout}
        title="Quản lý MFA nhân viên"
        securityControls={{
          openStaffDirectory: () => navigate(PATHS.ADMIN.STAFF_MFA),
        }}
      />
      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
        <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="mb-2 text-xs font-semibold text-brand-deep">
              Quản trị bảo mật
            </p>
            <h1 className="font-display text-2xl font-semibold text-text-primary">
              Quản lý MFA nhân viên
            </h1>
            <p className="mt-2 text-sm text-text-muted">
              Đặt lại xác thực khi nhân viên mất thiết bị và không còn mã khôi
              phục.
            </p>
          </div>
          <Button variant="ghost" onClick={onHome}>
            Quay về Trang chủ của tôi
          </Button>
        </div>
        <div className="mb-5">
          <SecurityAlert tone="warning">
            Chỉ đặt lại MFA sau khi xác minh trực tiếp danh tính nhân viên. Thao
            tác này thu hồi mã cũ và chấm dứt các phiên đang hoạt động.
          </SecurityAlert>
        </div>
        {notice && (
          <p
            role="status"
            className="mb-5 rounded-lg bg-normal-bg p-4 text-sm text-normal"
          >
            {notice}
          </p>
        )}
        <div className="overflow-hidden rounded-xl border border-border-subtle bg-surface shadow-sm">
          <div className="border-b border-border-subtle p-4">
            <label
              htmlFor="staff-mfa-query"
              className="mb-2 block text-xs font-medium text-text-secondary"
            >
              Tìm nhân viên
            </label>
            <input
              id="staff-mfa-query"
              value={query}
              onChange={(event) => {
                setQuery(event.target.value)
                setPage(1)
              }}
              placeholder="Nhập họ tên, tên đăng nhập hoặc mã nhân viên"
              className="w-full rounded-lg border border-border-subtle bg-canvas px-3 py-2.5 text-sm text-text-primary focus:outline-none focus:ring-2 focus:ring-brand-primary"
            />
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-border-subtle bg-canvas text-xs text-text-muted">
                <tr>
                  {[
                    "Nhân viên y tế",
                    "Khoa / Vai trò",
                    "Trạng thái MFA",
                    "Thao tác",
                  ].map((label) => (
                    <th
                      key={label}
                      className="whitespace-nowrap px-5 py-3 font-semibold"
                    >
                      {label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {paginatedList.map((account) => {
                  const state =
                    registry[account.user.id] || readMfaState(account.user.id)
                  const own = account.user.id === user.id
                  return (
                    <tr
                      key={account.user.id}
                      className="border-b border-border-subtle last:border-0"
                    >
                      <td className="px-5 py-4">
                        <p className="font-semibold text-text-primary">
                          {account.user.name}
                        </p>
                        <p className="mt-1 font-mono text-xs text-text-muted">
                          {account.username} · {account.employeeId}
                        </p>
                      </td>
                      <td className="px-5 py-4 text-text-secondary">
                        <p>{account.department}</p>
                        <p className="mt-1 text-xs text-text-muted">
                          {ROLE_LABELS[account.user.role]}
                        </p>
                      </td>
                      <td className="px-5 py-4">
                        <span
                          className={`whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold ${
                            state.needsSetup
                              ? "bg-warning-bg text-warning"
                              : "bg-normal-bg text-normal"
                          }`}
                        >
                          {state.needsSetup ? "Cần thiết lập lại" : "Đã bật"}
                        </span>
                        <p className="mt-2 whitespace-nowrap font-mono text-xs text-text-muted">
                          {availableCodes(state)}/8 mã còn lại
                        </p>
                      </td>
                      <td className="px-5 py-4">
                        <Button
                          variant="danger"
                          className="whitespace-nowrap"
                          disabled={own}
                          title={
                            own
                              ? "Quản trị viên không thể tự đặt lại MFA cho chính mình."
                              : undefined
                          }
                          onClick={() => {
                            setNotice("")
                            setTarget(account)
                          }}
                        >
                          Đặt lại MFA (Reset MFA)
                        </Button>
                        {own && (
                          <p className="mt-2 max-w-xs text-xs leading-relaxed text-critical">
                            Quản trị viên không thể tự đặt lại MFA cho chính
                            mình (Self-Reset Denial). Phải do một Quản trị viên
                            khác thực hiện.
                          </p>
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
            {!list.length && (
              <p className="p-6 text-center text-sm text-text-muted">
                Không tìm thấy nhân viên phù hợp.
              </p>
            )}
          </div>
          <Pagination
            currentPage={page}
            totalPages={totalPages}
            totalItems={list.length}
            pageSize={pageSize}
            onPageChange={setPage}
            onPageSizeChange={setPageSize}
            pageSizeOptions={[5, 10, 20]}
            itemLabel="nhân viên"
          />
        </div>
      </main>
      {target && (
        <AdminMfaResetModal
          actor={user}
          target={target}
          onClose={() => setTarget(null)}
          onReset={() => {
            setNotice(
              `Đã đặt lại MFA cho ${target.user.name}. Các phiên đã bị thu hồi; nhân viên phải thiết lập lại ở lần đăng nhập tiếp theo.`,
            )
            setTarget(null)
          }}
        />
      )}
    </div>
  )
}

export default StaffMfaPage
