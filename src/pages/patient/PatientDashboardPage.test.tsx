import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import { AuthContext, type AuthContextValue } from "@/contexts/authContext";
import PatientDashboardPage from "./PatientDashboardPage";

const FORBIDDEN_SAMPLE_STRINGS = [
  "HSSK-26-0001",
  "Nguyễn Văn An",
  "BN-26-0001",
  "Penicillin",
  "Aspirin",
  "PK-26-0128",
  "NT-26-0041",
  "Amlodipine",
  "CLS-26-01",
  "079xxxxxx123",
  "090xxxx567",
  "15/08/1985",
];

function renderDashboard(tab?: string): string {
  const authValue: AuthContextValue = {
    status: "authenticated",
    isAuthenticated: true,
    isLoading: false,
    user: {
      id: "PAT-REAL-99",
      name: "Trần Thị B",
      role: "patient",
    },
    claims: {
      sub: "PAT-REAL-99",
      exp: Math.floor(Date.now() / 1000) + 900,
      token_type: "access",
      role: "PATIENT",
    },
    mustChangePassword: false,
    completeAuthSession: vi.fn(() => null),
    refreshSession: vi.fn(async () => null),
    logout: vi.fn(async () => {}),
  };

  const initialEntry = tab ? `/patient?tab=${tab}` : "/patient";
  return renderToStaticMarkup(
    <AuthContext.Provider value={authValue}>
      <MemoryRouter initialEntries={[initialEntry]}>
        <PatientDashboardPage />
      </MemoryRouter>
    </AuthContext.Provider>,
  );
}

describe("PatientDashboardPage", () => {
  it("renders authenticated patient identity from session and hides all sample medical data", () => {
    const html = renderDashboard();

    expect(html).toContain("Trần Thị B");
    expect(html).toContain("PAT-REAL-99");
    expect(html).toContain("Chưa đồng bộ theo tài khoản");

    for (const sample of FORBIDDEN_SAMPLE_STRINGS) {
      expect(html).not.toContain(sample);
    }
  });

  it.each(["outpatient", "inpatient", "medications", "results"] as const)(
    "hides sample clinical records on tab %s",
    (tab) => {
      const html = renderDashboard(tab);

      expect(html).toContain("Trần Thị B");
      expect(html).toContain("PAT-REAL-99");

      for (const sample of FORBIDDEN_SAMPLE_STRINGS) {
        expect(html).not.toContain(sample);
      }
    },
  );
});

