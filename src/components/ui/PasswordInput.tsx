import { useState, type InputHTMLAttributes, type ReactNode } from 'react';
import { Icon } from './Icon';
import { TextInput } from './TextInput';

type PasswordInputProps = Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> & {
  label?: string;
  hint?: ReactNode;
  error?: string;
};

export function PasswordInput({ label, hint, error, ...props }: PasswordInputProps) {
  const [visible, setVisible] = useState(false);

  return (
    <TextInput
      type={visible ? 'text' : 'password'}
      label={label}
      hint={hint}
      error={error}
      autoComplete="current-password"
      {...props}
      trailing={
        <button
          type="button"
          onClick={() => setVisible((value) => !value)}
          aria-label={visible ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
          aria-pressed={visible}
          className="absolute inset-y-0 right-0 flex w-11 items-center justify-center rounded-r-lg text-text-muted hover:text-brand-deep"
        >
          <Icon name={visible ? 'eyeOff' : 'eye'} />
        </button>
      }
    />
  );
}

export default PasswordInput;
