import { LockKeyhole, Menu, Monitor, Moon, Plus, Sun } from 'lucide-react';
import { useAppData } from '../../context/AppDataContext.jsx';
import { useLock } from '../../context/LockContext.jsx';
import { ButtonLink } from '../common/Button.jsx';
import { BrandMark } from './Sidebar.jsx';
import { formatDate } from '../../utils/date.js';

const THEME_CYCLE = { light: 'dark', dark: 'system', system: 'light' };
const THEME_META = {
  light: { icon: Sun, label: 'Tema terang' },
  dark: { icon: Moon, label: 'Tema gelap' },
  system: { icon: Monitor, label: 'Tema mengikuti sistem' },
};

export function Header({ onOpenMenu }) {
  const { settings, actions } = useAppData();
  const { lock } = useLock();
  const theme = THEME_META[settings.theme] || THEME_META.system;
  const ThemeIcon = theme.icon;

  return (
    <header className="no-print sticky top-0 z-20 border-b border-slate-200 bg-white/85 backdrop-blur-md dark:border-slate-800 dark:bg-slate-950/80">
      <div className="mx-auto flex h-14 max-w-[1440px] items-center gap-3 px-4 sm:px-6 lg:px-8">
        <button
          type="button"
          onClick={onOpenMenu}
          className="-ml-1.5 inline-flex size-10 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 lg:hidden dark:text-slate-300 dark:hover:bg-slate-800"
          aria-label="Buka menu navigasi"
        >
          <Menu className="size-5" aria-hidden="true" />
        </button>
        <div className="min-w-0 flex-1 lg:hidden">
          <BrandMark appName={settings.appName} businessName={settings.businessName} />
        </div>
        <div className="hidden min-w-0 flex-1 lg:block">
          <p className="truncate text-sm font-medium text-slate-900 dark:text-slate-100">{settings.businessName}</p>
          <p className="text-xs text-slate-500 dark:text-slate-400">{formatDate(new Date(), 'long')} · Data tersimpan di browser ini</p>
        </div>
        <button
          type="button"
          onClick={() => actions.setTheme(THEME_CYCLE[settings.theme] || 'light')}
          className="inline-flex size-10 items-center justify-center rounded-lg text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-slate-50"
          aria-label={`${theme.label}. Klik untuk mengganti tema.`}
          title={theme.label}
        >
          <ThemeIcon className="size-5" aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={lock}
          className="inline-flex size-10 items-center justify-center rounded-lg text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-slate-50"
          aria-label="Kunci aplikasi (keluar)"
          title="Kunci aplikasi"
        >
          <LockKeyhole className="size-5" aria-hidden="true" />
        </button>
        {/* Dibungkus div: kelas "hidden" pada tombol kalah oleh "inline-flex" bawaan tombol. Di HP sudah ada tab Kalkulator di bawah. */}
        <div className="hidden sm:block">
          <ButtonLink to="/kalkulator" icon={Plus} size="md">
            Hitung HPP Baru
          </ButtonLink>
        </div>
      </div>
    </header>
  );
}
