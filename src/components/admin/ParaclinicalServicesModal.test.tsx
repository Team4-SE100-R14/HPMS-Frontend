import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { DepartmentResponse } from "@/types/department";
import { validateAdminParaclinicalServiceForm } from "@/services/paraclinicalService";
import ParaclinicalServicesModal from "./ParaclinicalServicesModal";

vi.mock("react-dom", async (importOriginal) => {
  const actual = await importOriginal<typeof import("react-dom")>();
  return {
    ...actual,
    createPortal: (node: ReactNode) => node,
  };
});

const PARACLINICAL_DEPT: DepartmentResponse = {
  departmentCode: "DEP_PARACLINICAL",
  departmentName: "Khoa Cận lâm sàng",
  departmentType: "PARACLINICAL",
  hasBeds: false,
  isActive: true,
  staffCount: 2,
  bedCount: 0,
};

describe("ParaclinicalServicesModal & validation", () => {
  beforeEach(() => {
    vi.stubGlobal("document", { body: {} });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("renders fixed-header and fixed-footer CLS catalog dialog with search, filters, and create action", () => {
    const html = renderToStaticMarkup(
      <ParaclinicalServicesModal
        department={PARACLINICAL_DEPT}
        onClose={vi.fn()}
      />,
    );

    expect(html).toContain("Danh mục dịch vụ cận lâm sàng (CLS)");
    expect(html).toContain("DEP_PARACLINICAL");
    expect(html).toContain("Khoa Cận lâm sàng");
    expect(html).toContain("Thêm dịch vụ CLS");
    expect(html).toContain("Tìm mã hoặc tên dịch vụ CLS");
    expect(html).toContain("Xét nghiệm");
    expect(html).toContain("CĐHA &amp; TDCN");
    expect(html).toContain("Đóng");
  });

  it("validates CLS service creation and editing inputs", () => {
    const invalidCreate = validateAdminParaclinicalServiceForm(
      {
        serviceCode: "bad code!",
        serviceName: "A",
        serviceType: "INVALID",
      },
      "create",
    );
    expect(invalidCreate.serviceCode).toBeTruthy();
    expect(invalidCreate.serviceName).toBeTruthy();
    expect(invalidCreate.serviceType).toBeTruthy();

    const validCreate = validateAdminParaclinicalServiceForm(
      {
        serviceCode: "XN-CRP",
        serviceName: "Định lượng CRP",
        serviceType: "LABORATORY",
        description: "Đánh giá viêm",
      },
      "create",
    );
    expect(Object.keys(validCreate)).toHaveLength(0);

    const validEdit = validateAdminParaclinicalServiceForm(
      {
        serviceName: "Chụp MRI sọ não",
        serviceType: "IMAGING",
      },
      "edit",
    );
    expect(Object.keys(validEdit)).toHaveLength(0);
  });
});
