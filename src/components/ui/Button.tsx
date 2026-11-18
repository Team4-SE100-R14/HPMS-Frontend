import type { ButtonHTMLAttributes } from "react";
import { Icon, type IconName } from "./Icon";

const VARIANTS = {
  primary:
    "bg-cta text-surface shadow-clinical-xs hover:bg-cta-hover disabled:bg-subsurface disabled:text-text-disabled",
  cta: "bg-cta text-surface shadow-clinical-xs hover:bg-cta-hover disabled:bg-subsurface disabled:text-text-disabled",
  ghost:
    "text-text-secondary hover:bg-subsurface disabled:opacity-48 disabled:text-text-muted",
  secondary:
    "border border-border-strong bg-surface text-text-secondary shadow-clinical-xs hover:border-brand-primary hover:bg-canvas hover:text-brand-primary disabled:opacity-48",
  outline:
    "border border-border-strong bg-surface text-text-secondary shadow-clinical-xs hover:border-brand-primary hover:bg-canvas hover:text-brand-primary disabled:opacity-48",
  report:
    "bg-cta text-surface shadow-clinical-xs hover:bg-cta-hover disabled:bg-subsurface disabled:text-text-disabled",
  danger:
    "bg-critical text-surface shadow-clinical-xs hover:bg-sptt-red disabled:bg-subsurface disabled:text-text-disabled",
  destructive:
    "bg-critical text-surface shadow-clinical-xs hover:bg-sptt-red disabled:bg-subsurface disabled:text-text-disabled",
  success:
    "bg-cta text-surface shadow-clinical-xs hover:bg-cta-hover disabled:bg-subsurface disabled:text-text-disabled",
} as const;

const SIZES = {
  sm: "px-2.5 py-1.5 text-xs font-semibold rounded-md",
  md: "px-4 py-2.5 text-sm font-semibold rounded-lg",
  lg: "px-4 py-2.5 text-base font-semibold rounded-lg",
} as const;

export type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: keyof typeof VARIANTS;
  size?: keyof typeof SIZES;
  icon?: IconName;
  iconPosition?: "start" | "end";
  fullWidth?: boolean;
};

export function Button({
  variant = "primary",
  size = "md",
  icon,
  iconPosition = "start",
  fullWidth = false,
  className = "",
  type = "button",
  children,
  ...props
}: ButtonProps) {
  const iconClassName = "h-4 w-4";
  return (
    <button
      type={type}
      className={`cursor-pointer inline-flex items-center justify-center gap-2 font-heading font-semibold transition-all duration-150 ease-out active:scale-[0.98] select-none hover:shadow-clinical-sm disabled:cursor-not-allowed disabled:active:scale-100 ${
        VARIANTS[variant] || VARIANTS.primary
      } ${SIZES[size] || SIZES.md} ${fullWidth ? "w-full" : ""} ${className}`}
      {...props}
    >
      {icon && iconPosition === "start" && (
        <Icon name={icon} className={iconClassName} />
      )}
      {children}
      {icon && iconPosition === "end" && (
        <Icon name={icon} className={iconClassName} />
      )}
    </button>
  );
}

export default Button;
