import { renderToStaticMarkup } from "react-dom/server"
import { MemoryRouter } from "react-router-dom"
import { describe, expect, it, vi } from "vitest"
import { AuthContext, type AuthContextValue } from "@/contexts/authContext"
import AdminDashboardPage from "./AdminDashboardPage"

const FORBIDDEN_MOCK_STRINGS = [
  "Nội tổng quát",
  "BS. Nguyễn Minh Tuấn",
  "Amoxicillin 500mg",
  "+ Thêm ca trực",
  "+ Thêm thuốc",
  "Hàng đợi phòng khám",
  "Ca trực bác sĩ",
  "+18 so với hôm qua",
  "6 ca phân công trong ngày",
]

function createAuthValue(role: "admin" | "physician"): AuthContextValue {
  return {
    status: "authenticated",
    isAuthenticated: true,
    isLoading: false,
    user: {
      id: role === "admin" ? "AD001" : "BS001",
      name: role === "admin" ? "admin_linh" : "dr_khoa",
      role,
      department: role === "admin" ? "DEP_ADMIN" : "DEP_OUTPATIENT",
    },
    claims: {
      sub: role === "admin" ? "AD001" : "BS001",
      exp: Math.floor(Date.now() / 1000) + 900,
      token_type: "access",
      role: role === "admin" ? "ADMIN" : "DOCTOR",
    },
    mustChangePassword: false,
    completeAuthSession: vi.fn(() => null),
    refreshSession: vi.fn(async () => null),
    logout: vi.fn(async () => {}),
  }
}

describe("AdminDashboardPage", () => {
  it("renders real overview navigation and zero mock operation data for admin", () => {
    const html = renderToStaticMarkup(
      <AuthContext.Provider value={createAuthValue("admin")}>
        <MemoryRouter initialEntries={["/admin"]}>
          <AdminDashboardPage />
        </MemoryRouter>
      </AuthContext.Provider>,
    )

    expect(html).toContain("Tổng quan")
    expect(html).toContain("Nhân sự &amp; Bảo mật")
    expect(html).toContain("Báo cáo")
    expect(html).toContain("Tổng quan vận hành")
    expect(html).toContain("Tiếp nhận hôm nay")
    expect(html).toContain("Công suất giường")
    expect(html).toContain("Nhân sự hoạt động")
    expect(html).toContain("Nhật ký hôm nay")

    for (const forbidden of FORBIDDEN_MOCK_STRINGS) {
      expect(html).not.toContain(forbidden)
    }
  })

  it("renders nothing when the user is not an admin", () => {
    const html = renderToStaticMarkup(
      <AuthContext.Provider value={createAuthValue("physician")}>
        <MemoryRouter initialEntries={["/admin"]}>
          <AdminDashboardPage />
        </MemoryRouter>
      </AuthContext.Provider>,
    )

    expect(html).toBe("")
  })
})
