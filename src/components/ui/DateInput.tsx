import {
  useEffect,
  useId,
  useRef,
  useState,
  type KeyboardEvent,
} from "react";
import { Calendar } from "@/components/ui/Icon";
import {
  formatDateMask,
  isoToDisplayDate,
  parseDisplayDateToIso,
} from "@/utils/dateInput";

export interface DateInputProps {
  id?: string;
  name?: string;
  label?: string;
  value: string;
  onChange: (isoValue: string) => void;
  onKeyDown?: (event: KeyboardEvent<HTMLInputElement>) => void;
  max?: string;
  min?: string;
  required?: boolean;
  disabled?: boolean;
  error?: string;
  hint?: string;
  placeholder?: string;
  ariaLabel?: string;
  showLeadingIcon?: boolean;
  className?: string;
  inputClassName?: string;
  wrapperClassName?: string;
}

/**
 * Locale-independent Vietnamese `dd/mm/yyyy` date input backed by an ISO `YYYY-MM-DD` value.
 * Users can type `dd/mm/yyyy` directly or click the calendar button to pick from a calendar.
 */
export function DateInput({
  id: providedId,
  name,
  label,
  value,
  onChange,
  onKeyDown,
  max,
  min,
  required,
  disabled,
  error,
  hint,
  placeholder = "dd/mm/yyyy",
  ariaLabel,
  showLeadingIcon = false,
  className = "",
  inputClassName = "",
  wrapperClassName = "",
}: DateInputProps) {
  const autoId = useId();
  const id = providedId ?? autoId;
  const errorId = `${id}-error`;
  const hintId = `${id}-hint`;
  const pickerRef = useRef<HTMLInputElement>(null);

  const [text, setText] = useState(() => isoToDisplayDate(value));

  useEffect(() => {
    const formatted = isoToDisplayDate(value);
    if (formatted) {
      setText(formatted);
    } else if (!value) {
      // Only clear visible text if it currently holds a valid date that was externally cleared
      setText((prev) => (parseDisplayDateToIso(prev) ? "" : prev));
    }
  }, [value]);

  const hasInvalidCompleteDate =
    text.length === 10 && parseDisplayDateToIso(text) === null;
  const displayedError =
    error || (hasInvalidCompleteDate ? "Ngày không hợp lệ (dd/mm/yyyy)." : "");

  const handleTextChange = (raw: string) => {
    const formatted = formatDateMask(raw);
    setText(formatted);
    if (!formatted) {
      onChange("");
      return;
    }
    const iso = parseDisplayDateToIso(formatted);
    onChange(iso ?? "");
  };

  const openPicker = () => {
    const picker = pickerRef.current;
    if (!picker || disabled) return;
    if (typeof picker.showPicker === "function") {
      try {
        picker.showPicker();
        return;
      } catch {
        // Fallback when browser restricts showPicker
      }
    }
    picker.focus();
    picker.click();
  };

  const describedBy =
    [displayedError ? errorId : null, hint ? hintId : null]
      .filter(Boolean)
      .join(" ") || undefined;

  const baseInputClasses =
    inputClassName ||
    `w-full rounded-lg border bg-canvas py-2.5 pr-9 font-mono text-sm text-text-primary placeholder:text-text-muted transition-colors focus:border-brand-primary focus:bg-surface focus:outline-none disabled:cursor-not-allowed disabled:opacity-50 ${
      showLeadingIcon ? "pl-9" : "pl-3.5"
    } ${displayedError ? "border-critical" : "border-border-subtle"}`;

  return (
    <div className={wrapperClassName}>
      {label && (
        <label
          htmlFor={id}
          className="mb-2 block text-sm font-medium text-text-secondary"
        >
          {label}
          {required && <span className="ml-0.5 text-critical">*</span>}
        </label>
      )}
      <div className={`relative flex items-center ${className}`}>
        {showLeadingIcon && (
          <Calendar
            aria-hidden="true"
            className="pointer-events-none absolute left-3 h-4 w-4 shrink-0 text-text-muted"
          />
        )}
        <input
          id={id}
          type="text"
          inputMode="numeric"
          autoComplete="off"
          placeholder={placeholder}
          maxLength={10}
          required={required}
          disabled={disabled}
          value={text}
          aria-label={ariaLabel ?? (label ? undefined : "Ngày sinh (dd/mm/yyyy)")}
          aria-invalid={displayedError ? true : undefined}
          aria-describedby={describedBy}
          onChange={(event) => handleTextChange(event.target.value)}
          onKeyDown={onKeyDown}
          className={baseInputClasses}
        />
        {name && <input type="hidden" name={name} value={value} />}
        <button
          type="button"
          tabIndex={-1}
          disabled={disabled}
          onClick={openPicker}
          aria-label="Chọn ngày từ lịch"
          title="Chọn ngày từ lịch"
          className="absolute right-2 flex h-7 w-7 cursor-pointer items-center justify-center rounded-md text-text-muted transition-colors hover:bg-subsurface hover:text-text-primary disabled:cursor-not-allowed disabled:opacity-40"
        >
          <Calendar aria-hidden="true" className="h-4 w-4" />
        </button>
        <input
          ref={pickerRef}
          type="date"
          tabIndex={-1}
          aria-hidden="true"
          disabled={disabled}
          min={min}
          max={max}
          value={value}
          onChange={(event) => {
            const iso = event.target.value;
            setText(isoToDisplayDate(iso));
            onChange(iso);
          }}
          className="pointer-events-none absolute right-2 h-7 w-7 opacity-0"
        />
      </div>
      {hint && !displayedError && (
        <p id={hintId} className="mt-1.5 text-xs text-text-muted">
          {hint}
        </p>
      )}
      {displayedError && (
        <p id={errorId} role="alert" className="mt-1.5 text-xs text-critical">
          {displayedError}
        </p>
      )}
    </div>
  );
}

export default DateInput;
