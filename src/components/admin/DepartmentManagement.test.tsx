import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { DepartmentResponse } from "@/types/department";
import DepartmentBedsModal from "./DepartmentBedsModal";
import DepartmentFormModal from "./DepartmentFormModal";
import DepartmentManagement from "./DepartmentManagement";

vi.mock("react-dom", async (importOriginal) => {
  const actual = await importOriginal<typeof import("react-dom")>();
  return {
    ...actual,
    createPortal: (node: ReactNode) => node,
  };
});

const BED_ENABLED_DEPT: DepartmentResponse = {
  departmentCode: "DEP_CARDIO",
  departmentName: "Khoa Tim mạch",
  departmentType: "INPATIENT",
  hasBeds: true,
  isActive: true,
  staffCount: 4,
  bedCount: 10,
};

const NO_BEDS_DEPT: DepartmentResponse = {
  departmentCode: "DEP_LABORATORY",
  departmentName: "Khoa Xét nghiệm",
  departmentType: "PARACLINICAL",
  hasBeds: false,
  isActive: true,
  staffCount: 3,
  bedCount: 0,
};

describe("DepartmentManagement & Modals", () => {
  beforeEach(() => {
    vi.stubGlobal("document", { body: {} });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("renders department management heading, filters, and create action", () => {
    const html = renderToStaticMarkup(<DepartmentManagement />);

    expect(html).toContain("Quản lý khoa / phòng &amp; giường bệnh");
    expect(html).toContain("Thêm khoa/phòng");
    expect(html).toContain("Danh sách khoa / phòng");
    expect(html).toContain("Có quản lý giường");
    expect(html).toContain("Không quản lý giường");
  });

  it("renders create department modal with code input and hasBeds checkbox", () => {
    const html = renderToStaticMarkup(
      <DepartmentFormModal mode="create" onClose={vi.fn()} onSaved={vi.fn()} />,
    );

    expect(html).toContain("Thêm khoa/phòng");
    expect(html).toContain("Mã khoa/phòng");
    expect(html).toContain("Cho phép quản lý giường bệnh");
    expect(html).toContain("Tạo khoa/phòng");
  });

  it("locks hasBeds toggle in edit modal when department already owns beds", () => {
    const html = renderToStaticMarkup(
      <DepartmentFormModal
        mode="edit"
        department={BED_ENABLED_DEPT}
        onClose={vi.fn()}
        onSaved={vi.fn()}
      />,
    );

    expect(html).toContain("Chỉnh sửa khoa/phòng");
    expect(html).toContain("DEP_CARDIO");
    expect(html).toContain("đang có 10 giường nên không thể tắt");
  });

  it("blocks bed creation form when department has hasBeds=false", () => {
    const html = renderToStaticMarkup(
      <DepartmentBedsModal
        department={NO_BEDS_DEPT}
        onClose={vi.fn()}
        onBedAdded={vi.fn()}
      />,
    );

    expect(html).toContain("Khoa Xét nghiệm");
    expect(html).toContain("chưa bật tùy chọn quản lý giường bệnh");
    expect(html).not.toContain("Thêm giường");
  });

  it("renders bed creation form when department is active and hasBeds=true", () => {
    const html = renderToStaticMarkup(
      <DepartmentBedsModal
        department={BED_ENABLED_DEPT}
        onClose={vi.fn()}
        onBedAdded={vi.fn()}
      />,
    );

    expect(html).toContain("Khoa Tim mạch");
    expect(html).toContain("Mã giường");
    expect(html).toContain("Số phòng");
    expect(html).toContain("Thêm giường");
    expect(html).toContain("Nhập hàng loạt từ tệp Excel");
    expect(html).toContain("Tải file mẫu (.xlsx)");
    expect(html).toContain("Tải lên Excel");
  });
});
