import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Clock,
} from "@/components/ui/Icon";
import type { FactCheckStatusMeta } from "./aiReportStatusMeta";

export function StatusIcon({ tone }: { tone: FactCheckStatusMeta["tone"] }) {
  if (tone === "verified") {
    return <CheckCircle2 aria-hidden="true" className="size-4 shrink-0" />;
  }
  if (tone === "failed") {
    return <AlertCircle aria-hidden="true" className="size-4 shrink-0" />;
  }
  if (tone === "unavailable") {
    return <AlertTriangle aria-hidden="true" className="size-4 shrink-0" />;
  }
  return <Clock aria-hidden="true" className="size-4 shrink-0 animate-pulse" />;
}
