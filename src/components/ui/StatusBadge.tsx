const TONES = {
  normal: 'bg-normal-bg text-normal',
  warning: 'bg-warning-bg text-warning',
  critical: 'bg-critical-bg text-critical',
  info: 'bg-info-bg text-info',
  muted: 'bg-subsurface text-text-muted',
} as const;

export type BadgeTone = keyof typeof TONES;

type StatusBadgeProps = {
  tone: BadgeTone;
  label: string;
  /** Dot colour follows the tone; keep it for status-like badges only. */
  withDot?: boolean;
};

export function StatusBadge({ tone, label, withDot = true }: StatusBadgeProps) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold ${TONES[tone]}`}
    >
      {withDot && <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-current" />}
      {label}
    </span>
  );
}

export default StatusBadge;
