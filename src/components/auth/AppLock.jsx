import { useEffect, useRef, useState } from 'react';
import { Eye, EyeOff, ImagePlus, KeyRound, LockKeyhole, LogIn, ShieldCheck, Trash2, TriangleAlert } from 'lucide-react';
import { useLock } from '../../context/LockContext.jsx';
import { useAppData } from '../../context/AppDataContext.jsx';
import { Button } from '../common/Button.jsx';
import { Field, TextInput } from '../common/FormControls.jsx';
import { Alert } from '../common/Feedback.jsx';
import { compressImageFile } from '../../utils/image.js';
import { LOCK_POLICY, resetDevice, ROLES } from '../../services/authService.js';

/** Input password dengan tombol tampil/sembunyi (paste tidak diblokir). */
export function PasswordInput({ label, value, onChange, error, hint, autoComplete, autoFocus, required = true }) {
  const [visible, setVisible] = useState(false);
  return (
    <Field label={label} error={error} hint={hint} required={required}>
      {({ id, describedBy, invalid }) => (
        <div className="relative">
          <input
            id={id}
            type={visible ? 'text' : 'password'}
            value={value}
            onChange={(event) => onChange(event.target.value)}
            autoComplete={autoComplete}
            autoFocus={autoFocus}
            aria-invalid={invalid || undefined}
            aria-describedby={describedBy}
            className="form-control pr-11 max-sm:text-base"
          />
          <button
            type="button"
            onClick={() => setVisible((current) => !current)}
            className="absolute inset-y-0 right-0 flex w-11 items-center justify-center rounded-r-lg text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-100"
            aria-label={visible ? 'Sembunyikan password' : 'Tampilkan password'}
            aria-pressed={visible}
          >
            {visible ? <EyeOff className="size-4" aria-hidden="true" /> : <Eye className="size-4" aria-hidden="true" />}
          </button>
        </div>
      )}
    </Field>
  );
}

/** Logo aplikasi: foto unggahan admin, atau tanda bawaan. */
export function AppLogo({ logo, size = 'size-24' }) {
  if (logo) return <img src={logo} alt="Logo aplikasi" width={96} height={96} className={`${size} rounded-full object-cover shadow-md ring-4 ring-white dark:ring-slate-800`} />;
  return (
    <span className={`flex ${size} items-center justify-center rounded-full bg-blue-600 text-white shadow-md ring-4 ring-white dark:bg-blue-500 dark:ring-slate-800`}>
      <svg viewBox="0 0 32 32" className="size-1/2" fill="none" aria-hidden="true">
        <path d="M9 22V10m0 6h7m0-6v12" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M20.5 22v-5.5M24.5 22V12" stroke="#6ee7b7" strokeWidth="2.6" strokeLinecap="round" />
      </svg>
    </span>
  );
}

/** Pilih/hapus logo. Gambar dikompres (maks 320px) karena disimpan di localStorage. */
export function LogoPicker({ logo, onChange }) {
  const inputRef = useRef(null);
  const [error, setError] = useState('');
  const handleFile = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    try {
      setError('');
      onChange(await compressImageFile(file, { maxSize: 320, quality: 0.85 }));
    } catch (problem) {
      setError(problem.message);
    }
  };
  return (
    <div className="flex items-center gap-4">
      <AppLogo logo={logo} size="size-16" />
      <div className="flex flex-wrap gap-2">
        <input ref={inputRef} type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={handleFile} tabIndex={-1} aria-hidden="true" />
        <Button variant="secondary" size="sm" icon={ImagePlus} onClick={() => inputRef.current?.click()}>
          {logo ? 'Ganti logo' : 'Unggah logo'}
        </Button>
        {logo && (
          <Button variant="ghost" size="sm" icon={Trash2} onClick={() => onChange(null)}>
            Hapus
          </Button>
        )}
        {error && <p className="w-full text-xs font-medium text-red-600 dark:text-red-400" role="alert">{error}</p>}
      </div>
    </div>
  );
}

function SetupForm() {
  const { setup } = useLock();
  const [form, setForm] = useState({ username: '', password: '', confirm: '', logo: null });
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const update = (patch) => {
    setForm((current) => ({ ...current, ...patch }));
    setErrors((current) => ({ ...current, ...Object.fromEntries(Object.keys(patch).map((key) => [key, undefined])) }));
  };
  const submit = async (event) => {
    event.preventDefault();
    setBusy(true);
    const result = await setup(form).catch((problem) => ({ ok: false, errors: { password: problem.message } }));
    setBusy(false);
    if (!result.ok) setErrors(result.errors);
  };
  return (
    <form onSubmit={submit} className="space-y-4" noValidate>
      <div>
        <h1 className="text-xl font-semibold text-slate-900 dark:text-slate-50">Buat akun admin</h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">Dibuat sekali di perangkat ini. Setelah itu aplikasi selalu meminta login.</p>
      </div>
      <TextInput label="ID admin" required value={form.username} onChange={(username) => update({ username })} error={errors.username} autoComplete="username" autoCapitalize="none" spellCheck={false} inputClassName="max-sm:text-base" />
      <PasswordInput label="Password" value={form.password} onChange={(password) => update({ password })} error={errors.password} hint={`Minimal ${LOCK_POLICY.minPasswordLength.admin} karakter.`} autoComplete="new-password" />
      <PasswordInput label="Ulangi password" value={form.confirm} onChange={(confirm) => update({ confirm })} error={errors.confirm} autoComplete="new-password" />
      <div>
        <p className="mb-2 text-sm font-medium text-slate-700 dark:text-slate-300">Logo halaman login (opsional)</p>
        <LogoPicker logo={form.logo} onChange={(logo) => update({ logo })} />
      </div>
      <Alert tone="warning" icon={TriangleAlert}>
        Password tidak bisa dipulihkan. Kalau lupa, satu-satunya jalan adalah menghapus semua data di perangkat ini, jadi simpan password baik-baik dan rutin unduh backup.
      </Alert>
      <Button type="submit" size="lg" icon={ShieldCheck} loading={busy} className="w-full">
        Simpan & masuk
      </Button>
    </form>
  );
}

function ForgotPassword({ onCancel }) {
  const [text, setText] = useState('');
  return (
    <div className="space-y-3 rounded-lg border border-red-200 p-3 dark:border-red-900">
      <p className="text-sm text-slate-700 dark:text-slate-300">
        Password tidak bisa dipulihkan. Untuk membuat akun baru, <strong>semua data di perangkat ini dihapus</strong> (produk, kas, pengaturan). Setelah itu data bisa dikembalikan dari file backup JSON.
      </p>
      <TextInput label="Ketik RESET untuk melanjutkan" value={text} onChange={setText} autoCapitalize="characters" inputClassName="max-sm:text-base" />
      <div className="flex flex-wrap gap-2">
        <Button
          variant="danger"
          icon={Trash2}
          disabled={text.trim() !== 'RESET'}
          onClick={() => {
            resetDevice();
            window.location.reload();
          }}
        >
          Hapus data & kunci
        </Button>
        <Button variant="ghost" onClick={onCancel}>
          Batal
        </Button>
      </div>
    </div>
  );
}

/**
 * Pintu admin dibuka lewat link `?admin` (sebelum tanda #, karena router memakai hash).
 * Ini hanya menyembunyikan form admin dari pengguna, bukan pengaman: kodenya publik,
 * jadi yang menjaga tetap password + pembatasan percobaan di authService.
 */
export function isAdminEntry() {
  return new URLSearchParams(window.location.search).has('admin');
}

function UserForgotNote({ onClose }) {
  return (
    <div className="space-y-2 rounded-lg border border-slate-200 p-3 text-sm text-slate-700 dark:border-slate-700 dark:text-slate-300">
      <p>Minta admin mengatur ulang password akun kamu. Data usaha tidak hilang.</p>
      <Button variant="ghost" onClick={onClose} className="min-h-11">
        Tutup
      </Button>
    </div>
  );
}

function LoginForm({ role }) {
  const { login } = useLock();
  const isAdminForm = role === ROLES.ADMIN;
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [blockedUntil, setBlockedUntil] = useState(0);
  const [now, setNow] = useState(() => Date.now());
  const [forgot, setForgot] = useState(false);
  const waitSeconds = Math.max(0, Math.ceil((blockedUntil - now) / 1000));

  useEffect(() => {
    if (!blockedUntil) return undefined;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [blockedUntil]);

  const submit = async (event) => {
    event.preventDefault();
    if (!username.trim() || !password) {
      setError('Isi ID dan password.');
      return;
    }
    setBusy(true);
    const result = await login(username, password, role).catch((problem) => ({ ok: false, error: problem.message }));
    setBusy(false);
    if (result.ok) return;
    setPassword('');
    setError(result.attemptsLeft ? `${result.error} Sisa ${result.attemptsLeft} percobaan.` : result.error);
    if (result.retryAfterMs) {
      setNow(Date.now());
      setBlockedUntil(Date.now() + result.retryAfterMs);
    }
  };

  return (
    <form onSubmit={submit} className="space-y-4" noValidate>
      <h1 className={isAdminForm ? 'flex items-center gap-2 text-lg font-semibold text-slate-900 dark:text-slate-50' : 'sr-only'}>
        {isAdminForm && <ShieldCheck className="size-5 text-blue-600 dark:text-blue-400" aria-hidden="true" />}
        {isAdminForm ? 'Masuk Admin' : 'Masuk'}
      </h1>
      <TextInput
        label={isAdminForm ? 'ID admin' : 'ID pengguna'}
        value={username}
        onChange={setUsername}
        autoComplete="username"
        autoCapitalize="none"
        spellCheck={false}
        inputClassName="max-sm:text-base"
      />
      <PasswordInput label="Password" value={password} onChange={setPassword} autoComplete="current-password" required={false} />
      {error && (
        <p className="text-sm font-medium text-red-600 dark:text-red-400" role="alert">
          {error}
          {waitSeconds > 0 && ` Coba lagi dalam ${waitSeconds} detik.`}
        </p>
      )}
      <Button type="submit" size="lg" icon={LogIn} loading={busy} disabled={waitSeconds > 0} className="w-full">
        Masuk
      </Button>
      {forgot ? (
        // Reset perangkat menghapus semua data, jadi hanya tersedia di pintu admin.
        isAdminForm ? <ForgotPassword onCancel={() => setForgot(false)} /> : <UserForgotNote onClose={() => setForgot(false)} />
      ) : (
        <button type="button" onClick={() => setForgot(true)} className="mx-auto flex min-h-11 items-center gap-1.5 px-3 text-sm text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-100">
          <KeyRound className="size-3.5" aria-hidden="true" />
          Lupa password?
        </button>
      )}
    </form>
  );
}

/** Perangkat kosong dibuka dari link pengguna: jangan tampilkan form admin. */
function NotReadyNote() {
  return (
    <div className="space-y-1 text-center">
      <h1 className="text-lg font-semibold text-slate-900 dark:text-slate-50">Belum disiapkan</h1>
      <p className="text-sm text-slate-600 dark:text-slate-400">Aplikasi belum disiapkan di perangkat ini. Minta admin menyiapkannya dulu.</p>
    </div>
  );
}

function LockScreen({ mode }) {
  const { logo } = useLock();
  const { settings } = useAppData();
  const adminEntry = isAdminEntry();
  let content = <LoginForm role={adminEntry ? ROLES.ADMIN : ROLES.USER} />;
  if (mode === 'setup') content = adminEntry ? <SetupForm /> : <NotReadyNote />;
  return (
    <main className="flex min-h-dvh items-center justify-center bg-slate-50 px-4 py-10 dark:bg-slate-950">
      <div className="w-full max-w-sm">
        <div className="mb-6 flex flex-col items-center text-center">
          <AppLogo logo={logo} />
          <p className="mt-4 text-lg font-semibold text-slate-900 dark:text-slate-50">{settings.appName}</p>
          <p className="text-sm text-slate-500 dark:text-slate-400">{settings.businessName}</p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6 dark:border-slate-800 dark:bg-slate-900">
          {content}
        </div>
        <p className="mt-4 flex items-center justify-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
          <LockKeyhole className="size-3.5" aria-hidden="true" />
          Data hanya tersimpan di perangkat ini
        </p>
      </div>
    </main>
  );
}

/** Menampilkan layar kunci sampai ada akun yang masuk; isi aplikasi baru dirender setelah terbuka. */
export function AppLockGate({ children }) {
  const { status } = useLock();
  return status === 'unlocked' ? children : <LockScreen mode={status} />;
}
