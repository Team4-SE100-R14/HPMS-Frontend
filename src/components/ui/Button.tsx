import type { ButtonHTMLAttributes } from 'react';
import { Icon, type IconName } from './Icon';

const VARIANTS = {
  primary:
    'bg-brand-primary text-surface shadow-clinical-sm hover:bg-brand-deep disabled:bg-subsurface disabled:text-text-muted',
  secondary:
    'border border-border-strong bg-surface text-text-secondary hover:bg-subsurface disabled:text-text-muted',
  ghost: 'text-text-secondary hover:bg-subsurface disabled:text-text-muted',
  danger: 'bg-critical text-surface shadow-clinical-sm hover:bg-critical/90 disabled:bg-subsurface disabled:text-text-muted',
} as const;

const SIZES = {
  sm: 'px-3 py-2 text-xs',
  md: 'px-4 py-2.5 text-sm',
} as const;

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: keyof typeof VARIANTS;
  size?: keyof typeof SIZES;
  icon?: IconName;
  iconPosition?: 'start' | 'end';
  fullWidth?: boolean;
};

export function Button({
  variant = 'primary',
  size = 'md',
  icon,
  iconPosition = 'start',
  fullWidth = false,
  className = '',
  type = 'button',
  children,
  ...props
}: ButtonProps) {
  const iconClassName = 'h-4 w-4';
  return (
    <button
      type={type}
      className={`inline-flex items-center justify-center gap-2 rounded-lg font-semibold transition-colors disabled:cursor-not-allowed ${VARIANTS[variant]} ${SIZES[size]} ${
        fullWidth ? 'w-full' : ''
      } ${className}`}
      {...props}
    >
      {icon && iconPosition === 'start' && <Icon name={icon} className={iconClassName} />}
      {children}
      {icon && iconPosition === 'end' && <Icon name={icon} className={iconClassName} />}
    </button>
  );
}

export default Button;
