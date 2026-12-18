import { useEffect, useId, useState } from 'react';
import { formatInputNumber, parseLocaleNumber } from '../../utils/currency.js';
import { InfoTip } from './InfoTip.jsx';

/**
 * Pembungkus field: label, tooltip istilah, petunjuk, dan pesan error.
 * children berupa fungsi ({ id, describedBy, invalid }) agar input terhubung ke label & error.
 */
export function Field({ label, hint, error, required, term, className = '', children, labelAction }) {
  const id = useId();
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;
  const describedBy = [hint ? hintId : null, error ? errorId : null].filter(Boolean).join(' ') || undefined;
  return (
    <div className={className}>
      {label && (
        <div className="mb-1.5 flex items-center justify-between gap-2">
          <label htmlFor={id} className="flex items-center gap-1 text-sm font-medium text-slate-700 dark:text-slate-300">
            {label}
            {required && (
              <span className="text-red-600 dark:text-red-400" aria-hidden="true">
                *
              </span>
            )}
            {term && <InfoTip term={term} />}
          </label>
          {labelAction}
        </div>
      )}
      {children({ id, describedBy, invalid: Boolean(error) })}
      {hint && !error && (
        <p id={hintId} className="mt-1 text-xs text-slate-500 dark:text-slate-400">
          {hint}
        </p>
      )}
      {error && (
        <p id={errorId} className="mt-1 text-xs font-medium text-red-600 dark:text-red-400" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}

export function TextInput({ label, hint, error, required, term, className, inputClassName = '', value, onChange, labelAction, ...props }) {
  return (
    <Field label={label} hint={hint} error={error} required={required} term={term} className={className} labelAction={labelAction}>
      {({ id, describedBy, invalid }) => (
        <input
          id={id}
          value={value ?? ''}
          onChange={(event) => onChange?.(event.target.value)}
          aria-invalid={invalid || undefined}
          aria-describedby={describedBy}
          aria-required={required || undefined}
          className={`form-control ${inputClassName}`}
          {...props}
        />
      )}
    </Field>
  );
}

export function TextArea({ label, hint, error, required, className, value, onChange, rows = 3, ...props }) {
  return (
    <Field label={label} hint={hint} error={error} required={required} className={className}>
      {({ id, describedBy, invalid }) => (
        <textarea
          id={id}
          rows={rows}
          value={value ?? ''}
          onChange={(event) => onChange?.(event.target.value)}
          aria-invalid={invalid || undefined}
          aria-describedby={describedBy}
          className="form-control resize-y"
          {...props}
        />
      )}
    </Field>
  );
}

/**
 * Select. options: [{value, label}] atau grup [{label, options: [...]}].
 */
export function Select({ label, hint, error, required, term, className, value, onChange, options = [], placeholder, selectClassName = '', ...props }) {
  return (
    <Field label={label} hint={hint} error={error} required={required} term={term} className={className}>
      {({ id, describedBy, invalid }) => (
        <select
          id={id}
          value={value ?? ''}
          onChange={(event) => onChange?.(event.target.value)}
          aria-invalid={invalid || undefined}
          aria-describedby={describedBy}
          className={`form-control pr-8 ${selectClassName}`}
          {...props}
        >
          {placeholder !== undefined && <option value="">{placeholder}</option>}
          {options.map((option) =>
            option.options ? (
              <optgroup key={option.label} label={option.label}>
                {option.options.map((item) => (
                  <option key={item.value} value={item.value}>
                    {item.label}
                  </option>
                ))}
              </optgroup>
            ) : (
              <option key={option.value} value={option.value} disabled={option.disabled}>
                {option.label}
              </option>
            ),
          )}
        </select>
      )}
    </Field>
  );
}

/**
 * Input angka format Indonesia (titik ribuan, koma desimal).
 * - Menolak tanda minus (angka tidak boleh negatif) kecuali allowNegative.
 * - Nilai dikirim ke onChange sebagai number (atau 0 bila kosong).
 */
export function NumberInput({
  label,
  hint,
  error,
  required,
  term,
  className,
  value,
  onChange,
  prefix,
  suffix,
  maxFractionDigits = 2,
  allowNegative = false,
  placeholder = '0',
  inputClassName = '',
  ...props
}) {
  const [text, setText] = useState(() => formatInputNumber(value, maxFractionDigits));
  const [focused, setFocused] = useState(false);
  const [localError, setLocalError] = useState(null);

  // Sinkronkan tampilan bila nilai berubah dari luar (mis. pilih bahan dari master).
  useEffect(() => {
    if (!focused) setText(formatInputNumber(value, maxFractionDigits));
  }, [value, focused, maxFractionDigits]);

  const handleChange = (raw) => {
    const pattern = allowNegative ? /[^\d.,-]/g : /[^\d.,]/g;
    const cleaned = raw.replace(pattern, '');
    setText(cleaned);
    const parsed = parseLocaleNumber(cleaned);
    if (parsed === null) {
      setLocalError(null);
      onChange?.(0);
    } else if (Number.isNaN(parsed)) {
      setLocalError('Format angka tidak valid.');
    } else {
      setLocalError(null);
      onChange?.(parsed);
    }
  };

  return (
    <Field label={label} hint={hint} error={error || localError} required={required} term={term} className={className}>
      {({ id, describedBy, invalid }) => (
        <div className="relative">
          {prefix && (
            <span className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3 text-sm text-slate-500 dark:text-slate-400">
              {prefix}
            </span>
          )}
          <input
            id={id}
            type="text"
            inputMode="decimal"
            autoComplete="off"
            value={text}
            placeholder={placeholder}
            onChange={(event) => handleChange(event.target.value)}
            onFocus={(event) => {
              setFocused(true);
              event.target.select();
            }}
            onBlur={() => {
              setFocused(false);
              if (!localError) setText(formatInputNumber(value, maxFractionDigits));
            }}
            aria-invalid={invalid || undefined}
            aria-describedby={describedBy}
            aria-required={required || undefined}
            className={`form-control num ${prefix ? 'pl-10' : ''} ${suffix ? 'pr-12' : ''} ${inputClassName}`}
            {...props}
          />
          {suffix && (
            <span className="pointer-events-none absolute inset-y-0 right-0 flex items-center pr-3 text-sm text-slate-500 dark:text-slate-400">
              {suffix}
            </span>
          )}
        </div>
      )}
    </Field>
  );
}

/** Saklar on/off yang aksesibel (role="switch"). */
export function Toggle({ checked, onChange, label, description, className = '', disabled }) {
  const id = useId();
  return (
    <div className={`flex items-start justify-between gap-4 ${className}`}>
      <div className="min-w-0">
        <label htmlFor={id} className="text-sm font-medium text-slate-700 dark:text-slate-300">
          {label}
        </label>
        {description && <p className="text-xs text-slate-500 dark:text-slate-400">{description}</p>}
      </div>
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={Boolean(checked)}
        disabled={disabled}
        onClick={() => onChange?.(!checked)}
        className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors duration-200 disabled:opacity-50 ${
          checked ? 'bg-blue-600 dark:bg-blue-500' : 'bg-slate-300 dark:bg-slate-700'
        }`}
      >
        <span
          className={`inline-block size-5 rounded-full bg-white shadow transition-transform duration-200 ${checked ? 'translate-x-5.5' : 'translate-x-0.5'}`}
        />
      </button>
    </div>
  );
}

/** Kontrol segmen (radio group bergaya tombol). */
export function SegmentedControl({ value, onChange, options, label, size = 'md', className = '' }) {
  const name = useId();
  return (
    <div role="radiogroup" aria-label={label} className={`inline-flex flex-wrap rounded-lg border border-slate-200 bg-slate-100 p-0.5 dark:border-slate-700 dark:bg-slate-800 ${className}`}>
      {options.map((option) => {
        const active = option.value === value;
        const Icon = option.icon;
        return (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={active}
            name={name}
            onClick={() => onChange(option.value)}
            className={`inline-flex items-center gap-1.5 rounded-md font-medium transition-colors duration-150 ${
              size === 'sm' ? 'px-2.5 py-1 text-xs' : 'px-3 py-1.5 text-sm'
            } ${
              active
                ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-950 dark:text-slate-50'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
            }`}
          >
            {Icon && <Icon className="size-4" aria-hidden="true" />}
            {option.label}
          </button>
        );
      })}
    </div>
  );
}

/** Slider + input angka untuk persentase. */
export function PercentSlider({ label, value, onChange, min = 0, max = 90, step = 0.5, term, error, hint }) {
  return (
    <div>
      <NumberInput label={label} term={term} value={value} onChange={onChange} suffix="%" maxFractionDigits={2} error={error} hint={hint} />
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={Math.min(max, Math.max(min, Number(value) || 0))}
        onChange={(event) => onChange(Number(event.target.value))}
        aria-label={`${label} (slider)`}
        className="mt-2 w-full"
      />
      <div className="num flex justify-between text-xs text-slate-500 dark:text-slate-400">
        <span>{min}%</span>
        <span>{max}%</span>
      </div>
    </div>
  );
}
