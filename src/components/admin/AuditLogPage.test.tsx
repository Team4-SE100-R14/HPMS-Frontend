import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { AuditLogDetail, AuditLogItem } from "@/types/analytics";
import AuditLogPage, { AuditDrawer } from "./AuditLogPage";

vi.mock("react-dom", async (importOriginal) => {
  const actual = await importOriginal<typeof import("react-dom")>();
  return {
    ...actual,
    createPortal: (node: ReactNode) => node,
  };
});

const FORBIDDEN_MOCK_STRINGS = [
  "LOG-92810",
  "1.482",
  "1,482",
  "SESS-8812",
  "SHA256-VALID",
  "EXP-20261005",
  "ChoDuyet",
  "DaKyGhiDe",
  "34.520",
  "Giám định chuỗi băm",
  "NhatKyHeThong",
];

const SAMPLE_ITEM: AuditLogItem = {
  logId: "log_real_901",
  timestamp: "2026-12-12T08:15:30Z",
  actorUserId: "usr_admin_1",
  actorUsername: "admin.linh",
  actorStaffId: "NV-ADM-01",
  actionType: "UNMASK",
  dataEntity: "patient",
  targetId: "BN-26-0001",
  outcome: "SUCCESS",
  hasDetail: true,
};

describe("AuditLogPage", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("renders real filter controls and contains zero legacy mock data", () => {
    const html = renderToStaticMarkup(<AuditLogPage />);

    expect(html).toContain("Nhật ký kiểm toán");
    expect(html).toContain("audit-from-date");
    expect(html).toContain("audit-to-date");
    expect(html).toContain("audit-action");
    expect(html).toContain("audit-entity");
    expect(html).toContain("audit-outcome");
    expect(html).toContain("audit-actor");
    expect(html).toContain("audit-target-id");
    expect(html).toContain("UNMASK");
    expect(html).toContain("RESET_MFA");
    expect(html).toContain("Thao tác nhạy cảm");
    expect(html).not.toContain("(trang này)");
    expect(html).not.toContain("(chính xác)");
    expect(html).not.toContain("auth.login");

    for (const forbidden of FORBIDDEN_MOCK_STRINGS) {
      expect(html).not.toContain(forbidden);
    }
  });

  it("renders AuditDrawer with sanitized PII changeDiff", () => {
    vi.stubGlobal("document", { body: {} });
    const detail: AuditLogDetail = {
      entry: SAMPLE_ITEM,
      changeDiff: {
        cccd: "***",
        note: "Giải mã hồ sơ BN-26-0001 phục vụ đối soát",
        nested: {
          status: { from: "MASKED", to: "UNMASKED" },
        },
      },
    };

    const html = renderToStaticMarkup(
      <AuditDrawer
        item={SAMPLE_ITEM}
        initialDetail={detail}
        onClose={() => {}}
      />,
    );

    expect(html).toContain("Nhật ký #log_real_901");
    expect(html).toContain("admin.linh");
    expect(html).toContain("Giải mã / Xem PII");
    expect(html).toContain("BN-26-0001");
    expect(html).toContain("***");
    expect(html).toContain("Trạng thái");
    expect(html).toContain("Đang che (MASKED)");
    expect(html).toContain("Đã mở xem (UNMASKED)");
    expect(html).not.toContain("Dữ liệu JSON");
    expect(html).not.toContain("SESS-8812");
  });

  it("renders unambiguous empty diff state when changeDiff is null", () => {
    vi.stubGlobal("document", { body: {} });
    const itemNoDiff: AuditLogItem = {
      ...SAMPLE_ITEM,
      logId: "log_real_902",
      actionType: "RESET_MFA",
      hasDetail: false,
    };

    const html = renderToStaticMarkup(
      <AuditDrawer
        item={itemNoDiff}
        initialDetail={{ entry: itemNoDiff, changeDiff: null }}
        onClose={() => {}}
      />,
    );

    expect(html).toContain("Nhật ký #log_real_902");
    expect(html).toContain("Đặt lại MFA");
    expect(html).toContain("Bản ghi này không lưu kèm dữ liệu thay đổi");
  });

  it("renders empty diff state when initialDetail is null and shows sibling keys for before/after", () => {
    vi.stubGlobal("document", { body: {} });
    const nullDetailHtml = renderToStaticMarkup(
      <AuditDrawer
        item={SAMPLE_ITEM}
        initialDetail={null}
        onClose={() => {}}
      />,
    );
    expect(nullDetailHtml).toContain("Bản ghi này không lưu kèm dữ liệu thay đổi");

    const beforeAfterWithExtraHtml = renderToStaticMarkup(
      <AuditDrawer
        item={SAMPLE_ITEM}
        initialDetail={{
          entry: SAMPLE_ITEM,
          changeDiff: {
            before: { status: "ACTIVE" },
            after: { status: "LOCKED" },
            reason: "Vi phạm chính sách truy cập",
          },
        }}
        onClose={() => {}}
      />,
    );
    expect(beforeAfterWithExtraHtml).toContain("</span>Trước</div>");
    expect(beforeAfterWithExtraHtml).toContain("</span>Sau</div>");
    expect(beforeAfterWithExtraHtml).toContain("Thông tin bổ sung");
    expect(beforeAfterWithExtraHtml).toContain("Vi phạm chính sách truy cập");
  });
});

