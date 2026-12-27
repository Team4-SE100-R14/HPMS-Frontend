import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  PatientRegistrationModal,
  validatePatientRegistration,
} from "./PatientRegistrationModal";

vi.mock("react-dom", async (importOriginal) => {
  const actual = await importOriginal<typeof import("react-dom")>();
  return {
    ...actual,
    createPortal: (node: ReactNode) => node,
  };
});

describe("PatientRegistrationModal & consent validation", () => {
  beforeEach(() => {
    vi.stubGlobal("document", { body: {} });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("renders mandatory unchecked health-data consent checkbox and dd/mm/yyyy DOB input", () => {
    const html = renderToStaticMarkup(
      <PatientRegistrationModal onClose={vi.fn()} onRegistered={vi.fn()} />,
    );

    expect(html).toContain("Ngày sinh (dd/mm/yyyy)");
    expect(html).toContain('placeholder="dd/mm/yyyy"');
    expect(html).toContain('name="healthDataConsent"');
    expect(html).toContain(
      "Tôi đồng ý cho bệnh viện lưu trữ và xử lý dữ liệu sức khỏe cá nhân theo quy định bảo mật",
    );
    expect(html).not.toContain('name="healthDataConsent" type="checkbox" checked');
  });

  it("blocks registration when healthDataConsent is false and passes when true", () => {
    const rejected = validatePatientRegistration({
      patientCode: "BN-26-0001",
      citizenId: "079095000123",
      dateOfBirth: "1995-07-04",
      password: "Patient#Pass123",
      healthDataConsent: false,
    });
    expect(rejected.healthDataConsent).toBeTruthy();

    const accepted = validatePatientRegistration({
      patientCode: "BN-26-0001",
      citizenId: "079095000123",
      dateOfBirth: "1995-07-04",
      password: "Patient#Pass123",
      healthDataConsent: true,
    });
    expect(accepted).toEqual({});
  });
});
