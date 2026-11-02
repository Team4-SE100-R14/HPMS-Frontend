import { useId, type InputHTMLAttributes, type ReactNode } from 'react';

type CheckboxInputProps = Omit<InputHTMLAttributes<HTMLInputElement>, 'type' | 'onChange'> & {
  label: ReactNode;
  description?: ReactNode;
  checked: boolean;
  onChange: (checked: boolean) => void;
};

export function CheckboxInput({
  label,
  description,
  checked,
  onChange,
  className = '',
  ...props
}: CheckboxInputProps) {
  const generatedId = useId();
  const id = props.id ?? generatedId;

  return (
    <div
      className={`flex items-start gap-3 ${props.disabled ? 'cursor-not-allowed opacity-60' : 'cursor-pointer'}`}
    >
      <input
        id={id}
        type="checkbox"
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
        className={`mt-0.5 h-4 w-4 shrink-0 rounded border-border-strong accent-brand-primary ${className}`}
        {...props}
      />
      <div className="min-w-0">
        <label htmlFor={id} className="block text-sm leading-relaxed text-text-secondary">
          {label}
        </label>
        {description && <p className="mt-1 text-xs leading-relaxed text-text-muted">{description}</p>}
      </div>
    </div>
  );
}

export default CheckboxInput;
