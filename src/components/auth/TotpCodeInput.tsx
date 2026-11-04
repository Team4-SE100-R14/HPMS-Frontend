import { useRef, type ClipboardEvent, type KeyboardEvent } from 'react';

const CODE_LENGTH = 6;

type TotpCodeInputProps = {
  value: string;
  onChange: (value: string) => void;
  invalid?: boolean;
  describedBy?: string;
  groupLabel?: string;
};

/** Six single-character boxes that behave like one numeric field. */
export function TotpCodeInput({
  value,
  onChange,
  invalid = false,
  describedBy,
  groupLabel = 'Mã xác thực 6 chữ số',
}: TotpCodeInputProps) {
  const inputs = useRef<(HTMLInputElement | null)[]>([]);

  const writeAt = (index: number, characters: string) => {
    const digits = characters.replace(/\D/g, '').slice(0, CODE_LENGTH - index);
    if (!digits) return;
    const next = value.padEnd(CODE_LENGTH, ' ').split('');
    for (let offset = 0; offset < digits.length; offset += 1) next[index + offset] = digits[offset];
    onChange(next.join('').trimEnd());
    inputs.current[Math.min(index + digits.length, CODE_LENGTH - 1)]?.focus();
  };

  const clearAt = (index: number) => {
    const next = value.split('');
    next[index] = '';
    onChange(next.join(''));
  };

  const focusIndex = (index: number) => {
    const target = inputs.current[Math.max(0, Math.min(index, CODE_LENGTH - 1))];
    target?.focus();
    target?.select();
  };

  const handleKeyDown = (index: number) => (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Backspace' && !value[index] && index > 0) {
      event.preventDefault();
      clearAt(index - 1);
      focusIndex(index - 1);
    }
    if (event.key === 'ArrowLeft') {
      event.preventDefault();
      focusIndex(index - 1);
    }
    if (event.key === 'ArrowRight') {
      event.preventDefault();
      focusIndex(index + 1);
    }
  };

  const handlePaste = (index: number) => (event: ClipboardEvent<HTMLInputElement>) => {
    event.preventDefault();
    writeAt(index, event.clipboardData.getData('text'));
  };

  return (
    <div
      role="group"
      aria-label={groupLabel}
      className="mx-auto flex w-full max-w-sm justify-center gap-2 sm:gap-3"
    >
      {Array.from({ length: CODE_LENGTH }, (_, index) => (
        <input
          key={index}
          ref={(element) => {
            inputs.current[index] = element;
          }}
          aria-label={`Chữ số thứ ${index + 1}`}
          aria-invalid={invalid || undefined}
          aria-describedby={describedBy}
          type="text"
          inputMode="numeric"
          pattern="[0-9]"
          autoComplete={index === 0 ? 'one-time-code' : 'off'}
          value={value[index] ?? ''}
          onChange={(event) => {
            const typed = event.target.value.slice(-1);
            if (!typed) clearAt(index);
            else writeAt(index, typed);
          }}
          onKeyDown={handleKeyDown(index)}
          onPaste={handlePaste(index)}
          onFocus={(event) => event.target.select()}
          className={`aspect-square w-full min-w-0 max-w-14 rounded-lg border bg-canvas text-center font-mono text-xl font-semibold text-text-primary placeholder:text-border-strong focus:outline-none focus:ring-2 focus:ring-brand-primary ${
            invalid ? 'border-critical-border' : 'border-border-strong'
          }`}
          placeholder="•"
        />
      ))}
    </div>
  );
}

export default TotpCodeInput;
