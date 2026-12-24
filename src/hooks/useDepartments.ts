import { useEffect, useMemo, useState } from "react";
import { getErrorMessage, isAbortError } from "@/services/apiError";
import { departmentService } from "@/services/departmentService";
import type { DepartmentOption, DepartmentResponse } from "@/types/department";
import {
  fallbackDepartmentOptions,
  registerDepartmentNames,
  toDepartmentOptions,
} from "@/utils/departments";

export interface UseDepartmentsOptions {
  /** Only active departments (default). Pass `false` to include retired ones. */
  activeOnly?: boolean;
  /** Restrict to departments that do (or do not) own beds. */
  hasBeds?: boolean;
}

export interface UseDepartmentsResult {
  departments: DepartmentOption[];
  loading: boolean;
  error: string;
  /** True while the list is the offline fallback rather than the catalog. */
  isFallback: boolean;
  reload: () => void;
}

const catalogCache = new Map<string, DepartmentResponse[]>();

export function departmentCacheKey(options: UseDepartmentsOptions): string {
  return `${options.activeOnly ?? true}|${options.hasBeds ?? "any"}`;
}

/** Forget every cached catalog, e.g. after the administrator changed one. */
export function invalidateDepartmentCache(): void {
  catalogCache.clear();
}

/**
 * The department catalog (`GET /v1/departments`), shared by every screen that
 * lists departments. Answers are cached for the session; the seeded
 * departments stand in while the request is in flight or when it fails so a
 * form is never left with an empty list.
 */
export function useDepartments(
  options: UseDepartmentsOptions = {},
): UseDepartmentsResult {
  const activeOnly = options.activeOnly ?? true;
  const hasBeds = options.hasBeds;
  const cacheKey = departmentCacheKey({ activeOnly, hasBeds });
  const [reloadNonce, setReloadNonce] = useState(0);
  const [settled, setSettled] = useState<{
    key: string;
    items: DepartmentResponse[] | null;
    error: string;
  }>({ key: "", items: null, error: "" });

  const requestKey = `${cacheKey}|${reloadNonce}`;
  const cached = reloadNonce === 0 ? catalogCache.get(cacheKey) : undefined;

  useEffect(() => {
    if (cached) return;
    const controller = new AbortController();
    departmentService
      .listDepartments({ activeOnly, hasBeds }, { signal: controller.signal })
      .then((items) => {
        catalogCache.set(cacheKey, items);
        registerDepartmentNames(items);
        setSettled({ key: requestKey, items, error: "" });
      })
      .catch((err: unknown) => {
        if (isAbortError(err)) return;
        setSettled({ key: requestKey, items: null, error: getErrorMessage(err) });
      });
    return () => controller.abort();
  }, [activeOnly, cacheKey, cached, hasBeds, requestKey]);

  const reload = () => {
    catalogCache.delete(cacheKey);
    setReloadNonce((nonce) => nonce + 1);
  };

  const items = cached ?? (settled.key === requestKey ? settled.items : null);
  const loading = !cached && settled.key !== requestKey;
  const error = settled.key === requestKey ? settled.error : "";

  const departments = useMemo(
    () =>
      items
        ? toDepartmentOptions(items)
        : fallbackDepartmentOptions({ hasBeds }),
    [items, hasBeds],
  );

  return {
    departments,
    loading,
    error,
    isFallback: items === null,
    reload,
  };
}
