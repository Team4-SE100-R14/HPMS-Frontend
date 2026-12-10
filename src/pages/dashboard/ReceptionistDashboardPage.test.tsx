import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import { AuthContext, type AuthContextValue } from "@/contexts/authContext";
import ReceptionistDashboardPage from "./ReceptionistDashboardPage";

const FORBIDDEN_PROTOTYPE_STRINGS = [
  "Phạm Thị Lan Anh",
  "NV-26-030",
  "Chọn mẫu: Nguyễn Văn An",
  "PK Tim mạch",
  "PK Hô hấp",
  "PK Nội tổng quát",
  "hpms-intake-queue-v1",
  "hpms-patient-registry-v1",
  "Sửa hồ sơ",
  ">Điều phối<",
];

describe("ReceptionistDashboardPage", () => {
  it("renders real reception shell backed by auth session without demo fixtures", () => {
    const authValue: AuthContextValue = {
      status: "authenticated",
      isAuthenticated: true,
      isLoading: false,
      user: {
        id: "usr_receptionist_001",
        name: "receptionist_emma",
        role: "receptionist",
        department: "DEP_OUTPATIENT",
      },
      claims: {
        sub: "usr_receptionist_001",
        exp: Math.floor(Date.now() / 1000) + 900,
        token_type: "access",
        role: "RECEPTIONIST",
      },
      mustChangePassword: false,
      completeAuthSession: vi.fn(() => null),
      refreshSession: vi.fn(async () => null),
      logout: vi.fn(async () => {}),
    };

    const html = renderToStaticMarkup(
      <AuthContext.Provider value={authValue}>
        <MemoryRouter initialEntries={["/reception"]}>
          <ReceptionistDashboardPage />
        </MemoryRouter>
      </AuthContext.Provider>,
    );

    expect(html).toContain("Tiếp Nhận &amp; Điều Phối Khám");
    expect(html).toContain("Danh Sách Chờ Khám");
    expect(html).toContain("receptionist_emma");
    expect(html).toContain("Chưa có bệnh nhân nào được chọn");

    for (const forbidden of FORBIDDEN_PROTOTYPE_STRINGS) {
      expect(html).not.toContain(forbidden);
    }
  });
});
