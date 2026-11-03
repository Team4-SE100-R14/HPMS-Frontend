import { useId, useState, type InputHTMLAttributes } from "react";
import { Icon } from "./Icon";

type TextInputProps = InputHTMLAttributes<HTMLInputElement> & {
  label: string;
  error?: string;
  hint?: string;
};

export function TextInput({
  label,
  error,
  hint,
  id,
  className = "",
  ...props
}: TextInputProps) {
  const generatedId = useId();
  const inputId = id || generatedId;
  return (
    <div className="space-y-2">
      <label
        htmlFor={inputId}
        className="block text-sm font-semibold text-text-secondary"
      >
        {label}
      </label>
      <input
        {...props}
        id={inputId}
        aria-invalid={!!error}
        aria-describedby={error || hint ? `${inputId}-description` : undefined}
        className={`min-h-11 w-full rounded-lg border border-border-strong bg-surface px-3.5 py-2.5 text-sm text-text-primary placeholder:text-text-muted focus:border-brand-deep focus:outline-2 focus:outline-brand-deep/25 aria-invalid:border-critical ${className}`}
      />
      {(error || hint) && (
        <p
          id={`${inputId}-description`}
          role={error ? "alert" : undefined}
          className={`text-xs leading-relaxed ${error ? "text-critical-text" : "text-text-muted"}`}
        >
          {error || hint}
        </p>
      )}
    </div>
  );
}

export function PasswordInput(props: Omit<TextInputProps, "type">) {
  const [visible, setVisible] = useState(false);
  return (
    <div className="relative">
      <TextInput
        {...props}
        type={visible ? "text" : "password"}
        className={`pr-14 ${props.className || ""}`}
      />
      <button
        type="button"
        aria-label={visible ? "Ẩn mật khẩu" : "Hiện mật khẩu"}
        aria-pressed={visible}
        onClick={() => setVisible(!visible)}
        className="absolute right-1 top-8 flex h-11 w-11 items-center justify-center rounded-lg text-text-muted hover:bg-subsurface focus-visible:outline-2 focus-visible:outline-brand-deep"
      >
        <Icon name={visible ? "eyeOff" : "eye"} />
      </button>
    </div>
  );
}
