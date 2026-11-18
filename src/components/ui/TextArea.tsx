import type { TextareaHTMLAttributes } from "react";
import { TextArea as BaseTextArea } from "./TextInput";

export type TextAreaProps = TextareaHTMLAttributes<HTMLTextAreaElement> & {
  label?: string;
  hint?: string;
  error?: string;
};

export function TextArea({
  label,
  hint,
  error,
  className = "",
  ...props
}: TextAreaProps) {
  if (!label && !hint && !error) {
    return <BaseTextArea className={className} {...props} />;
  }

  return (
    <div className="min-w-0">
      {label && (
        <label
          htmlFor={props.id}
          className="mb-2 block text-sm font-medium text-text-secondary"
        >
          {label}
          {props.required && (
            <span aria-hidden="true" className="text-critical">
              {" "}
              *
            </span>
          )}
        </label>
      )}
      <BaseTextArea className={className} {...props} />
      {error ? (
        <p className="mt-2 text-sm text-critical">{error}</p>
      ) : hint ? (
        <p className="mt-2 text-xs text-text-muted">{hint}</p>
      ) : null}
    </div>
  );
}

export default TextArea;
