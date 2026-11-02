import type { ReactNode } from 'react';
import { Icon } from './Icon';

const TONES = {
  info: 'border-info/20 bg-info-bg text-info',
  warning: 'border-warning/30 bg-warning-bg text-warning',
  danger: 'border-critical-border bg-critical-bg text-critical',
  success: 'border-normal/25 bg-normal-bg text-normal',
} as const;

export type AlertTone = keyof typeof TONES;

type AlertProps = {
  tone?: AlertTone;
  /** Set an id when a form field points at this message with `aria-describedby`. */
  id?: string;
  title?: ReactNode;
  children: ReactNode;
};

export function Alert({ tone = 'info', id, title, children }: AlertProps) {
  return (
    <div
      id={id}
      role={tone === 'danger' ? 'alert' : 'status'}
      className={`flex items-start gap-3 rounded-lg border p-4 text-sm leading-relaxed ${TONES[tone]}`}
    >
      <Icon name="alert" className="mt-0.5 h-5 w-5 shrink-0" />
      <div className="min-w-0 space-y-1">
        {title && <p className="font-semibold">{title}</p>}
        <div>{children}</div>
      </div>
    </div>
  );
}

export default Alert;
