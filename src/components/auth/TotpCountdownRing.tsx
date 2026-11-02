import { TOTP_PERIOD_SECONDS } from '@/utils/totp';

/** Progress ring for the current TOTP time window; values are frozen until the API supplies them. */
export function TotpCountdownRing({
  remainingSeconds,
  periodSeconds = TOTP_PERIOD_SECONDS,
}: {
  remainingSeconds: number;
  periodSeconds?: number;
}) {
  return (
    <div className="flex items-center justify-center gap-3 text-sm text-text-muted">
      <div className="relative h-10 w-10 shrink-0">
        <svg aria-hidden="true" viewBox="0 0 40 40" className="h-full w-full -rotate-90">
          <circle
            cx="20"
            cy="20"
            r="16"
            fill="none"
            stroke="currentColor"
            strokeWidth="3"
            className="text-border-subtle"
          />
          <circle
            cx="20"
            cy="20"
            r="16"
            fill="none"
            stroke="currentColor"
            strokeWidth="3"
            strokeLinecap="round"
            pathLength={periodSeconds}
            strokeDasharray={`${remainingSeconds} ${periodSeconds}`}
            className="text-brand-primary"
          />
        </svg>
        <span
          aria-hidden="true"
          className="absolute inset-0 flex items-center justify-center font-mono text-xs font-semibold text-brand-deep"
        >
          {remainingSeconds}
        </span>
      </div>
      <p>
        Mã mới mỗi <strong className="font-mono font-semibold text-brand-deep">{periodSeconds}s</strong> · phiên
        này còn{' '}
        <strong className="font-mono font-semibold text-brand-deep">{remainingSeconds}s</strong>
      </p>
    </div>
  );
}

export default TotpCountdownRing;
