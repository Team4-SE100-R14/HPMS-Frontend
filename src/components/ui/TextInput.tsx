import { useId, type InputHTMLAttributes, type ReactNode } from "react";
import { getFieldDescriptionId } from "@/utils/fieldIds";
import { Field } from "./Field";

const CONTROL_CLASS =
  "w-full rounded-lg border border-border-strong bg-surface px-3 py-2.5 font-sans text-sm text-text-primary placeholder:text-text-muted focus:outline-none focus:ring-2 focus:ring-brand-primary focus:border-transparent transition-colors";

type TextInputProps = InputHTMLAttributes<HTMLInputElement> & {
  label?: string;
  hint?: ReactNode;
  error?: string;
  /** Rendered on top of the input, e.g. a show/hide password button. */
  trailing?: ReactNode;
};

export function TextInput({
  label,
  hint,
  error,
  trailing,
  className = "",
  ...props
}: TextInputProps) {
  const generatedId = useId();
  const id = props.id ?? generatedId;

  const input = (
    <input
      id={id}
      aria-invalid={error ? true : undefined}
      aria-describedby={getFieldDescriptionId(id, !!error, !!hint)}
      className={`${CONTROL_CLASS} ${error ? "border-critical-border" : "border-border-strong"} ${
        trailing ? "pr-11" : ""
      } ${className}`}
      {...props}
    />
  );

  const control = trailing ? (
    <div className="relative">
      {input}
      {trailing}
    </div>
  ) : (
    input
  );

  if (!label) return control;

  return (
    <Field
      label={label}
      htmlFor={id}
      hint={hint}
      error={error}
      required={props.required}
    >
      {control}
    </Field>
  );
}

export default TextInput;
