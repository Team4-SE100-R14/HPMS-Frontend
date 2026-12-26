import { describe, expect, it } from "vitest";
import { ApiError } from "@/services/apiError";
import type { AuditActionType } from "@/types/analytics";
import {
  AUDIT_ACTION_META,
  AUDIT_ENTITY_OPTIONS,
  extractStructuredDiff,
  flattenAuditRecord,
  formatAuditActor,
  formatAuditError,
  formatAuditTimestamp,
  formatHumanAuditValue,
  getDefaultAuditDateRange,
  getHospitalTodayIso,
  shiftIsoDate,
  validateAuditDateRange,
} from "./auditLog";

describe("auditLog utils", () => {
  it("computes hospital today and default 7-day range in Asia/Ho_Chi_Minh", () => {
    // 2026-12-12T18:30:00Z is 2026-12-13T01:30:00+07:00 in Vietnam
    const instant = new Date("2026-12-12T18:30:00Z");
    expect(getHospitalTodayIso(instant)).toBe("2026-12-13");
    expect(getDefaultAuditDateRange(7, instant)).toEqual({
      from: "2026-12-07",
      to: "2026-12-13",
    });
    expect(shiftIsoDate("2026-03-01", -1)).toBe("2026-02-28");
  });

  it("validates date range rules matching backend ReportPeriod", () => {
    const today = "2026-12-13";
    expect(validateAuditDateRange("2026-12-01", "2026-12-13", today)).toBeNull();
    expect(validateAuditDateRange("2026-12-13", "2026-12-13", today)).toBeNull();
    expect(validateAuditDateRange("2026-12-14", "2026-12-13", today)).toContain(
      "không được lớn hơn ngày kết thúc",
    );
    expect(validateAuditDateRange("2026-12-01", "2026-12-14", today)).toContain(
      "không được lớn hơn ngày hôm nay",
    );
    expect(validateAuditDateRange("", "2026-12-13", today)).toContain(
      "đầy đủ ngày",
    );
  });

  it("formats audit timestamps in hospital timezone with safe fallback", () => {
    expect(formatAuditTimestamp("2026-12-12T18:05:09Z")).toBe(
      "13/12/2026 01:05:09",
    );
    expect(formatAuditTimestamp("not-a-date")).toBe("not-a-date");
    expect(formatAuditTimestamp("")).toBe("—");
  });

  it("covers all 13 backend AuditConstants actions including sensitive actions", () => {
    const allActions: AuditActionType[] = [
      "LOGIN",
      "LOGOUT",
      "VIEW",
      "ADD",
      "UPDATE",
      "CANCEL",
      "LOCK",
      "AUTO_LOCK",
      "DELETE",
      "EXPORT",
      "UNMASK",
      "RESET_MFA",
      "SYSTEM_WARNING",
    ];
    for (const action of allActions) {
      expect(AUDIT_ACTION_META[action]).toBeDefined();
      expect(AUDIT_ACTION_META[action].label.length).toBeGreaterThan(0);
    }
    expect(AUDIT_ACTION_META.UNMASK.sensitive).toBe(true);
    expect(AUDIT_ACTION_META.RESET_MFA.sensitive).toBe(true);
  });

  it("formats known and anonymous actors explicitly", () => {
    expect(
      formatAuditActor({
        actorUsername: "admin.hung",
        actorStaffId: "NV-001",
        actorUserId: "usr-1",
      }),
    ).toEqual({ primary: "admin.hung", secondary: "NV-001" });

    expect(
      formatAuditActor({
        actorUsername: null,
        actorStaffId: null,
        actorUserId: null,
      }),
    ).toEqual({ primary: "Hệ thống / Chưa xác định", secondary: null });
  });

  it("extracts structured diff cleanly for empty, before/after, nested from/to, and generic JSON", () => {
    expect(extractStructuredDiff(null)).toEqual({ kind: "empty" });

    expect(
      extractStructuredDiff({
        before: { status: "ACTIVE" },
        after: { status: "LOCKED" },
      }),
    ).toEqual({
      kind: "beforeAfter",
      before: { status: "ACTIVE" },
      after: { status: "LOCKED" },
    });

    expect(
      extractStructuredDiff({
        before: { status: "ACTIVE" },
        after: { status: "LOCKED" },
        reason: "override",
        note: "checked",
      }),
    ).toEqual({
      kind: "beforeAfter",
      before: { status: "ACTIVE" },
      after: { status: "LOCKED" },
      extra: { reason: "override", note: "checked" },
    });

    const pairs = extractStructuredDiff({
      phone: "***",
      nested: {
        role: { from: "NURSE", to: "DOCTOR" },
      },
    });
    expect(pairs.kind).toBe("fieldPairs");
    if (pairs.kind === "fieldPairs") {
      expect(pairs.rows).toEqual([
        { field: "nested.role", before: "NURSE", after: "DOCTOR" },
      ]);
    }

    expect(extractStructuredDiff({ reason: "MFA reset", mfaSecret: "***" })).toEqual({
      kind: "json",
      value: { reason: "MFA reset", mfaSecret: "***" },
    });
  });

  it("translates 403 and RPT_001/RPT_002 English backend messages into Vietnamese", () => {
    expect(
      formatAuditError(
        new ApiError({
          status: 403,
          errorCode: "SYS_009",
          message: "Access Denied",
        }),
      ),
    ).toContain("Quản trị viên");

    expect(
      formatAuditError(
        new ApiError({
          status: 400,
          errorCode: "RPT_001",
          message: "Start date cannot exceed end date.",
        }),
      ),
    ).toBe("Ngày bắt đầu không được lớn hơn ngày kết thúc.");

    expect(
      formatAuditError(
        new ApiError({
          status: 400,
          errorCode: "RPT_002",
          message: "End date cannot be later than today.",
        }),
      ),
    ).toBe("Ngày kết thúc không được lớn hơn ngày hôm nay.");
  });

  it("excludes non-existent auth.login entity from AUDIT_ENTITY_OPTIONS", () => {
    expect(AUDIT_ENTITY_OPTIONS.some((item) => item.value === "auth.login")).toBe(
      false,
    );
  });

  it("translates backend error codes and dependencies in audit changeDiff", () => {
    expect(formatHumanAuditValue("DEP_004")).toContain("Không thể xóa khoa/phòng");

    const fromCodeOnly = flattenAuditRecord({
      reason: "DEP_004",
      dependencies: "1 nhân viên",
    });
    expect(fromCodeOnly).toEqual([
      {
        key: "reason",
        label: "Lý do",
        value: expect.stringContaining("Không thể xóa khoa/phòng"),
      },
      {
        key: "dependencies",
        label: "Dữ liệu đang phụ thuộc",
        value: "1 nhân viên",
      },
    ]);

    const withReasonMessage = flattenAuditRecord({
      reason: "DEP_004",
      reasonMessage: "Không thể xóa khoa/phòng vì vẫn còn dữ liệu liên quan: 1 nhân viên.",
      dependencies: "1 nhân viên",
    });
    expect(withReasonMessage).toEqual([
      {
        key: "reason",
        label: "Lý do",
        value: "Không thể xóa khoa/phòng vì vẫn còn dữ liệu liên quan: 1 nhân viên.",
      },
      {
        key: "dependencies",
        label: "Dữ liệu đang phụ thuộc",
        value: "1 nhân viên",
      },
    ]);
  });
});

