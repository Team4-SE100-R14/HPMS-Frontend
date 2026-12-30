// @vitest-environment jsdom
import { act, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { departmentService } from "@/services/departmentService";
import type { DepartmentResponse } from "@/types/department";
import {
  departmentCacheKey,
  invalidateDepartmentCache,
  useDepartments,
} from "./useDepartments";

const SAMPLE_DEPARTMENTS: DepartmentResponse[] = [
  {
    departmentCode: "DEP_OUTPATIENT",
    departmentName: "Khoa Khám bệnh",
    departmentType: "OUTPATIENT",
    hasBeds: false,
    isActive: true,
    bedCount: 0,
    staffCount: 4,
  },
  {
    departmentCode: "DEP_INPATIENT",
    departmentName: "Khoa Nội tổng hợp",
    departmentType: "INPATIENT",
    hasBeds: true,
    isActive: true,
    bedCount: 10,
    staffCount: 6,
  },
];

describe("useDepartments", () => {
  beforeEach(() => {
    invalidateDepartmentCache();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    invalidateDepartmentCache();
  });

  it("builds deterministic cache keys", () => {
    expect(departmentCacheKey({})).toBe("true|any");
    expect(departmentCacheKey({ activeOnly: false, hasBeds: true })).toBe(
      "false|true",
    );
  });

  it("loads catalog, caches for subsequent mounts, and supports reload", async () => {
    const listSpy = vi
      .spyOn(departmentService, "listDepartments")
      .mockResolvedValue(SAMPLE_DEPARTMENTS);

    const { result, unmount } = renderHook(() =>
      useDepartments({ activeOnly: true }),
    );
    expect(result.current.loading).toBe(true);
    expect(result.current.isFallback).toBe(true);

    await waitFor(() => {
      expect(result.current.loading).toBe(false);
    });
    expect(result.current.isFallback).toBe(false);
    expect(result.current.departments).toHaveLength(2);
    expect(listSpy).toHaveBeenCalledTimes(1);
    unmount();

    // Remount hits cache without refetching
    const second = renderHook(() => useDepartments({ activeOnly: true }));
    expect(second.result.current.loading).toBe(false);
    expect(second.result.current.isFallback).toBe(false);
    expect(listSpy).toHaveBeenCalledTimes(1);

    // Reload invalidates cache and refetches
    act(() => {
      second.result.current.reload();
    });
    await waitFor(() => {
      expect(listSpy).toHaveBeenCalledTimes(2);
    });
  });

  it("falls back gracefully and exposes error on failure", async () => {
    vi.spyOn(departmentService, "listDepartments").mockRejectedValue(
      new Error("Catalog unavailable"),
    );

    const { result } = renderHook(() => useDepartments({ hasBeds: true }));
    await waitFor(() => {
      expect(result.current.loading).toBe(false);
    });
    expect(result.current.isFallback).toBe(true);
    expect(result.current.error).toContain("Catalog unavailable");
    expect(result.current.departments.length).toBeGreaterThan(0);
  });
});
