import { useId, type ReactNode, type SelectHTMLAttributes } from 'react';
import { getFieldDescriptionId } from '@/utils/fieldIds';
import { Field } from './Field';

export type SelectOption = { value: string; label: string };

const CONTROL_CLASS =
  'w-full rounded-lg border bg-canvas px-3 py-2.5 body-clinical text-text-primary focus:outline-none focus:ring-2 focus:ring-brand-primary focus:border-transparent transition-colors disabled:cursor-not-allowed disabled:bg-subsurface disabled:text-text-muted';

type SelectInputProps = SelectHTMLAttributes<HTMLSelectElement> & {
  label?: string;
  hint?: ReactNode;
  error?: string;
  options: readonly (string | SelectOption)[];
  placeholder?: string;
};

function normalize(option: string | SelectOption): SelectOption {
  return typeof option === 'string' ? { value: option, label: option } : option;
}

export function SelectInput({
  label,
  hint,
  error,
  options,
  placeholder,
  className = '',
  ...props
}: SelectInputProps) {
  const generatedId = useId();
  const id = props.id ?? generatedId;

  const select = (
    <select
      id={id}
      aria-invalid={error ? true : undefined}
      aria-describedby={getFieldDescriptionId(id, !!error, !!hint)}
      className={`${CONTROL_CLASS} ${error ? 'border-critical-border' : 'border-border-subtle'} ${className}`}
      {...props}
    >
      {placeholder && <option value="">{placeholder}</option>}
      {options.map((option) => {
        const { value, label: optionLabel } = normalize(option);
        return (
          <option key={value} value={value}>
            {optionLabel}
          </option>
        );
      })}
    </select>
  );

  if (!label) return select;

  return (
    <Field label={label} htmlFor={id} hint={hint} error={error} required={props.required}>
      {select}
    </Field>
  );
}

export default SelectInput;
