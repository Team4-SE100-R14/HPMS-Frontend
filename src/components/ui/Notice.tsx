import type { ReactNode } from "react";
import { Check, Info } from "./Icon";

export function Notice({
  children,
  tone = "info",
}: {
  children: ReactNode;
  tone?: "info" | "warning" | "success" | "error";
}) {
  const colors = {
    info: "border-info/20 bg-info-bg text-info",
    warning: "border-warning/20 bg-warning-bg text-warning",
    success: "border-normal/25 bg-normal-bg text-normal-deep",
    error: "border-critical-border bg-critical-bg text-critical-text",
  };
  return (
    <div
      role={tone === "error" ? "alert" : "status"}
      className={`flex items-start gap-3 rounded-lg border p-3.5 text-sm leading-relaxed ${colors[tone]}`}
    >
      {tone === "success" ? (
        <Check
          aria-hidden="true"
          strokeWidth={1.8}
          className="mt-0.5 h-4 w-4 shrink-0"
        />
      ) : (
        <Info
          aria-hidden="true"
          strokeWidth={1.8}
          className="mt-0.5 h-4 w-4 shrink-0"
        />
      )}
      <div>{children}</div>
    </div>
  );
}
