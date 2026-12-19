import { InfoTip } from './InfoTip.jsx';

export function Card({ as: Component = 'section', className = '', children, ...props }) {
  return (
    <Component className={`card ${className}`} {...props}>
      {children}
    </Component>
  );
}

/** Header kartu: ikon, judul, deskripsi, istilah (tooltip), dan aksi di kanan. */
export function CardHeader({ title, description, icon: Icon, actions, term, className = '', id }) {
  return (
    <div className={`flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 px-4 py-3.5 sm:px-5 dark:border-slate-800 ${className}`}>
      <div className="flex min-w-0 items-start gap-3">
        {Icon && (
          <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300">
            <Icon className="size-4" aria-hidden="true" />
          </span>
        )}
        <div className="min-w-0">
          <h2 id={id} className="flex items-center gap-1.5 text-sm font-semibold text-slate-900 dark:text-slate-50">
            {title}
            {term && <InfoTip term={term} />}
          </h2>
          {description && <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">{description}</p>}
        </div>
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function CardBody({ className = '', children }) {
  return <div className={`px-4 py-4 sm:px-5 ${className}`}>{children}</div>;
}

/** Judul halaman + deskripsi + tombol aksi utama. */
export function PageHeader({ title, description, actions, badge }) {
  return (
    <div className="mb-6 flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
      <div className="min-w-0 md:flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-xl font-semibold tracking-tight text-slate-900 sm:text-2xl dark:text-slate-50">{title}</h1>
          {badge}
        </div>
        {description && <p className="mt-1 max-w-3xl text-sm text-slate-600 dark:text-slate-400">{description}</p>}
      </div>
      {/* Mobile: tombol mengisi lebar baris secara merata. Desktop: satu baris di kanan, tidak terlipat. */}
      {actions && <div className="flex flex-wrap items-center gap-2 max-sm:[&>*]:flex-1 md:shrink-0 md:justify-end">{actions}</div>}
    </div>
  );
}
