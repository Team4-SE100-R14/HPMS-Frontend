import { useState, type InputHTMLAttributes, type ReactNode } from "react";
import { Eye, EyeOff } from "./Icon";
import { TextInput } from "./TextInput";

type PasswordInputProps = Omit<InputHTMLAttributes<HTMLInputElement>, "type"> & {
  label?: ReactNode;
  hint?: ReactNode;
  error?: string;
};

/** Password field with the show/hide toggle used across the auth screens. */
export function PasswordInput({ className = "", ...props }: PasswordInputProps) {
  const [visible, setVisible] = useState(false);
  return (
    <TextInput
      type={visible ? "text" : "password"}
      autoComplete="current-password"
      {...props}
      className={`pr-12 ${className}`}
      trailing={
        <button
          type="button"
          onClick={() => setVisible((value) => !value)}
          aria-label={visible ? "Ẩn mật khẩu" : "Hiện mật khẩu"}
          aria-pressed={visible}
          className="absolute inset-y-0 right-0 flex w-11 cursor-pointer items-center justify-center rounded-r-lg text-text-muted transition-colors hover:text-brand-deep"
        >
          {visible ? (
            <EyeOff aria-hidden="true" strokeWidth={1.75} className="h-5 w-5" />
          ) : (
            <Eye aria-hidden="true" strokeWidth={1.75} className="h-5 w-5" />
          )}
        </button>
      }
    />
  );
}

export default PasswordInput;
