export type SpinnerSize = "xs" | "sm" | "md" | "lg";

const SIZE_CLASSES: Record<SpinnerSize, string> = {
  xs: "size-3.5 border-2",
  sm: "size-4 border-2",
  md: "size-6 border-[2.5px]",
  lg: "size-8 border-[3px]",
};

export interface SpinnerProps {
  size?: SpinnerSize;
  className?: string;
  label?: string;
}

/**
 * Standardized clinical circular spinner.
 * Uses the brand cyan accent on a soft translucent track and respects reduced-motion settings.
 */
export function Spinner({
  size = "md",
  className = "",
  label,
}: SpinnerProps) {
  return (
    <span
      role={label ? "status" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      className={`inline-block shrink-0 animate-spin rounded-full border-brand-primary/20 border-t-brand-primary ${SIZE_CLASSES[size]} ${className}`}
    />
  );
}

export interface LoadingStateProps {
  label?: string;
  size?: SpinnerSize;
  compact?: boolean;
  className?: string;
}

/**
 * Standardized centered loading state for tables, panels, and modals.
 */
export function LoadingState({
  label = "Đang tải dữ liệu…",
  size = "md",
  compact = false,
  className = "",
}: LoadingStateProps) {
  return (
    <div
      role="status"
      aria-live="polite"
      className={`flex flex-col items-center justify-center gap-2.5 text-center text-text-muted ${
        compact ? "py-6" : "py-10"
      } ${className}`}
    >
      <Spinner size={size} />
      <p className="text-sm font-medium text-text-secondary">{label}</p>
    </div>
  );
}

export default Spinner;
