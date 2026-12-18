import { forwardRef } from 'react';
import { Link } from 'react-router-dom';
import { LoaderCircle } from 'lucide-react';

const VARIANTS = {
  primary:
    'bg-blue-600 text-white shadow-sm shadow-blue-900/10 hover:bg-blue-700 active:bg-blue-800 dark:bg-blue-500 dark:hover:bg-blue-400 dark:text-white',
  secondary:
    'border border-slate-300 bg-white text-slate-700 shadow-sm shadow-slate-900/[0.03] hover:bg-slate-50 hover:text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800',
  ghost: 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-slate-50',
  danger: 'bg-red-600 text-white shadow-sm hover:bg-red-700 active:bg-red-800 dark:bg-red-600 dark:hover:bg-red-500',
  'danger-outline':
    'border border-red-200 bg-white text-red-700 hover:bg-red-50 dark:border-red-900 dark:bg-slate-900 dark:text-red-400 dark:hover:bg-red-950/50',
  success: 'bg-emerald-600 text-white shadow-sm hover:bg-emerald-700 dark:bg-emerald-600 dark:hover:bg-emerald-500',
};

const SIZES = {
  sm: 'h-8 gap-1.5 rounded-lg px-2.5 text-xs',
  md: 'h-10 gap-2 rounded-lg px-3.5 text-sm',
  lg: 'h-11 gap-2 rounded-xl px-4 text-sm',
  icon: 'size-9 rounded-lg',
  'icon-sm': 'size-8 rounded-lg',
};

/** Kelas tombol yang bisa dipakai ulang (mis. untuk <Link>). */
export function buttonClasses({ variant = 'primary', size = 'md', className = '' } = {}) {
  return `inline-flex shrink-0 items-center justify-center font-medium whitespace-nowrap transition-colors duration-150 disabled:pointer-events-none disabled:opacity-50 ${VARIANTS[variant] || VARIANTS.primary} ${SIZES[size] || SIZES.md} ${className}`;
}

export const Button = forwardRef(function Button(
  { variant = 'primary', size = 'md', icon: Icon, iconRight: IconRight, loading = false, className = '', children, type = 'button', disabled, ...props },
  ref,
) {
  const iconSize = size === 'sm' || size === 'icon-sm' ? 'size-3.5' : 'size-4';
  return (
    <button
      ref={ref}
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={buttonClasses({ variant, size, className })}
      {...props}
    >
      {loading ? (
        <LoaderCircle className={`${iconSize} animate-spin`} aria-hidden="true" />
      ) : (
        Icon && <Icon className={iconSize} aria-hidden="true" />
      )}
      {children}
      {IconRight && !loading && <IconRight className={iconSize} aria-hidden="true" />}
    </button>
  );
});

export function ButtonLink({ to, variant = 'primary', size = 'md', icon: Icon, className = '', children, ...props }) {
  const iconSize = size === 'sm' ? 'size-3.5' : 'size-4';
  return (
    <Link to={to} className={buttonClasses({ variant, size, className })} {...props}>
      {Icon && <Icon className={iconSize} aria-hidden="true" />}
      {children}
    </Link>
  );
}
