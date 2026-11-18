import {
  forwardRef,
  useId,
  type InputHTMLAttributes,
  type ReactNode,
  type TextareaHTMLAttributes,
} from "react";

const field =
  "w-full rounded-lg border border-border-strong bg-surface px-3 py-2.5 font-sans text-sm text-text-primary placeholder:text-text-disabled transition-[border-color,box-shadow] duration-150 ease-out focus:border-brand-primary focus:outline-none focus:ring-3 focus:ring-brand-primary/20 aria-[invalid=true]:border-[1.5px] aria-[invalid=true]:border-critical aria-[invalid=true]:bg-critical-bg disabled:cursor-not-allowed disabled:bg-subsurface disabled:text-text-muted";

type TextInputProps = InputHTMLAttributes<HTMLInputElement> & {
  /** Omit to render the bare control, the way the prototype screens label it themselves. */
  label?: ReactNode;
  hint?: ReactNode;
  error?: string;
  /** Rendered over the control, e.g. a show/hide password button. */
  trailing?: ReactNode;
};

export const TextInput = forwardRef<HTMLInputElement, TextInputProps>(
  ({ className = "", label, hint, error, trailing, ...props }, ref) => {
    const generatedId = useId();
    const id = props.id ?? generatedId;
    const needsWrapper = !!label || !!error || !!hint;

    const input = (
      <input
        ref={ref}
        id={needsWrapper ? id : props.id}
        aria-invalid={error ? true : undefined}
        aria-describedby={
          needsWrapper
            ? error
              ? `${id}-error`
              : hint
                ? `${id}-hint`
                : undefined
            : undefined
        }
        className={`${field} ${className}`}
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

    if (!needsWrapper) return control;

    return (
      <div className="min-w-0">
        <label
          htmlFor={id}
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
        {control}
        {error ? (
          <p id={`${id}-error`} className="mt-2 text-sm text-critical">
            {error}
          </p>
        ) : hint ? (
          <p id={`${id}-hint`} className="mt-2 text-xs text-text-muted">
            {hint}
          </p>
        ) : null}
      </div>
    );
  },
);
TextInput.displayName = "TextInput";

export function TextArea({
  className = "",
  ...props
}: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea className={`${field} ${className}`} {...props} />;
}

export default TextInput;
