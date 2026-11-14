import { useId, type TextareaHTMLAttributes } from "react";
import { getFieldDescriptionId } from "@/utils/fieldIds";
import { Field } from "./Field";

const CONTROL_CLASS =
  "w-full rounded-lg border border-border-strong bg-surface px-3 py-2.5 font-sans text-sm text-text-primary placeholder:text-text-muted focus:outline-none focus:ring-2 focus:ring-brand-primary focus:border-transparent transition-colors";

type TextAreaProps = TextareaHTMLAttributes<HTMLTextAreaElement> & {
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
  const generatedId = useId();
  const id = props.id ?? generatedId;

  const textarea = (
    <textarea
      id={id}
      aria-invalid={error ? true : undefined}
      aria-describedby={getFieldDescriptionId(id, !!error, !!hint)}
      className={`${CONTROL_CLASS} ${error ? "border-critical-border" : "border-border-strong"} ${className}`}
      {...props}
    />
  );

  if (!label) return textarea;

  return (
    <Field
      label={label}
      htmlFor={id}
      hint={hint}
      error={error}
      required={props.required}
    >
      {textarea}
    </Field>
  );
}

export default TextArea;
