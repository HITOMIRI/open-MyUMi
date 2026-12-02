import type { ReactNode } from 'react';

/** Solid ink frame = live, dashed = held back, yellow block = needs a look. */
export function EfState({
  tone,
  children,
}: {
  tone?: 'alert' | 'draft' | 'hidden';
  children: ReactNode;
}) {
  const modifier =
    tone === 'alert' ? ' is-alert' : tone === 'draft' ? ' is-draft' : tone === 'hidden' ? ' is-hidden' : '';
  return <span className={`ef-state${modifier}`}>{children}</span>;
}

/** A pressable filter block; the pressed one turns accent-highlighted. */
export function EfChip({
  pressed,
  onClick,
  children,
}: {
  pressed?: boolean;
  onClick?(): void;
  children: ReactNode;
}) {
  return (
    <button className="ef-chip" type="button" aria-pressed={pressed} onClick={onClick}>
      {children}
    </button>
  );
}

/** Segmented single choice; the current segment is ink. */
export function EfSegmented({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string;
  options: { value: string; label: string }[];
  onChange(value: string): void;
}) {
  return (
    <div className="ef-seg" role="radiogroup" aria-label={label}>
      {options.map((option) => (
        <label key={option.value}>
          <input
            type="radio"
            name={label}
            value={option.value}
            checked={option.value === value}
            onChange={() => onChange(option.value)}
          />
          <span>{option.label}</span>
        </label>
      ))}
    </div>
  );
}

/** A labelled native select, styled by the kit's form rules. */
export function EfSelectField({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string;
  options: { value: string; label: string }[];
  onChange(value: string): void;
}) {
  return (
    <div className="ef-form picker">
      <label className="field">
        <span>{label}</span>
        <select value={value} onChange={(event) => onChange(event.target.value)}>
          {options.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      </label>
    </div>
  );
}
