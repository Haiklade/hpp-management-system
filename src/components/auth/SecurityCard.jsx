import { useState } from 'react';
import { KeyRound, LockKeyhole, ShieldCheck, Trash2, UserPlus, UserRound, Users } from 'lucide-react';
import { useLock } from '../../context/LockContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { useConfirm } from '../../context/ConfirmContext.jsx';
import { Card, CardBody, CardHeader } from '../common/Card.jsx';
import { Button } from '../common/Button.jsx';
import { Badge } from '../common/Badge.jsx';
import { TextInput } from '../common/FormControls.jsx';
import { LogoPicker, PasswordInput } from './AppLock.jsx';
import { LOCK_POLICY, ROLES } from '../../services/authService.js';

/** State form kecil + error per field, dipakai berulang di kartu ini. */
function useMiniForm(initial) {
  const [form, setForm] = useState(initial);
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const update = (patch) => {
    setForm((current) => ({ ...current, ...patch }));
    setErrors({});
  };
  const run = async (action, onSuccess) => {
    setBusy(true);
    // crypto.subtle / localStorage bisa melempar (konteks tidak aman, kuota penuh) → tampilkan sebagai error form.
    const result = await action(form).catch((problem) => ({ ok: false, errors: { password: problem.message } }));
    setBusy(false);
    if (!result.ok) {
      setErrors(result.errors || {});
      return;
    }
    setForm(initial);
    onSuccess?.(result);
  };
  return { form, errors, busy, update, run };
}

function ChangePasswordForm() {
  const { changePassword } = useLock();
  const toast = useToast();
  const { form, errors, busy, update, run } = useMiniForm({ current: '', password: '', confirm: '' });
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        run(changePassword, () => toast.success('Password diganti.'));
      }}
      className="space-y-3"
      noValidate
    >
      <p className="text-sm font-medium text-slate-700 dark:text-slate-300">Ganti password saya</p>
      <PasswordInput label="Password lama" value={form.current} onChange={(current) => update({ current })} error={errors.current} autoComplete="current-password" />
      <PasswordInput label="Password baru" value={form.password} onChange={(password) => update({ password })} error={errors.password} autoComplete="new-password" />
      <PasswordInput label="Ulangi password baru" value={form.confirm} onChange={(confirm) => update({ confirm })} error={errors.confirm} autoComplete="new-password" />
      <Button type="submit" icon={KeyRound} loading={busy}>
        Ganti password
      </Button>
    </form>
  );
}

function ResetUserPasswordForm({ account, onDone }) {
  const { resetUserPassword } = useLock();
  const toast = useToast();
  const { form, errors, busy, update, run } = useMiniForm({ password: '', confirm: '' });
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        run((values) => resetUserPassword(account.id, values), () => {
          toast.success(`Password ${account.username} diganti.`);
          onDone();
        });
      }}
      className="mt-3 grid gap-3 sm:grid-cols-2"
      noValidate
    >
      <PasswordInput label="Password baru" value={form.password} onChange={(password) => update({ password })} error={errors.password} autoComplete="new-password" />
      <PasswordInput label="Ulangi password" value={form.confirm} onChange={(confirm) => update({ confirm })} error={errors.confirm} autoComplete="new-password" />
      <div className="flex gap-2 sm:col-span-2">
        <Button type="submit" size="sm" icon={KeyRound} loading={busy}>
          Simpan password
        </Button>
        <Button variant="ghost" size="sm" onClick={onDone}>
          Batal
        </Button>
      </div>
    </form>
  );
}

/** Admin: daftar akun, tambah pengguna, reset password, hapus pengguna. */
function AccountManager() {
  const { accounts, account: me, addUser, removeUser } = useLock();
  const toast = useToast();
  const confirm = useConfirm();
  const [resettingId, setResettingId] = useState(null);
  const { form, errors, busy, update, run } = useMiniForm({ username: '', password: '', confirm: '' });

  const handleRemove = async (account) => {
    const ok = await confirm({
      title: `Hapus akun ${account.username}?`,
      message: 'Akun ini tidak bisa login lagi. Data usaha (produk, kas, laporan) tidak ikut terhapus.',
      confirmText: 'Hapus akun',
    });
    if (!ok) return;
    const result = await removeUser(account.id);
    result.ok ? toast.success(`Akun ${account.username} dihapus.`) : toast.error(result.error);
  };

  return (
    <div className="space-y-4">
      <p className="flex items-center gap-2 text-sm font-medium text-slate-700 dark:text-slate-300">
        <Users className="size-4" aria-hidden="true" />
        Kelola akun
      </p>
      <ul className="divide-y divide-slate-200 rounded-xl border border-slate-200 dark:divide-slate-800 dark:border-slate-800">
        {accounts.map((account) => (
          <li key={account.id} className="px-3 py-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <UserRound className="size-4 text-slate-400" aria-hidden="true" />
              {/* min-w-24: tanpa batas bawah, nama menyusut sampai 0 px di HP karena tombol aksi ikut satu baris. */}
              <span className="min-w-24 flex-1 truncate text-sm font-medium text-slate-800 dark:text-slate-200">
                {account.username}
                {account.id === me?.id && <span className="font-normal text-slate-500 dark:text-slate-400"> (saya)</span>}
              </span>
              <Badge tone={account.role === ROLES.ADMIN ? 'blue' : 'neutral'}>{account.role === ROLES.ADMIN ? 'Admin' : 'Pengguna'}</Badge>
              {account.role === ROLES.USER && (
                <>
                  <Button variant="ghost" size="sm" icon={KeyRound} onClick={() => setResettingId(resettingId === account.id ? null : account.id)}>
                    Reset password
                  </Button>
                  <Button variant="ghost" size="icon-sm" icon={Trash2} onClick={() => handleRemove(account)} aria-label={`Hapus akun ${account.username}`} />
                </>
              )}
            </div>
            {resettingId === account.id && <ResetUserPasswordForm account={account} onDone={() => setResettingId(null)} />}
          </li>
        ))}
      </ul>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          run(addUser, (result) => toast.success(`Akun ${result.account.username} dibuat. Sekarang dia bisa login dengan ID & password itu.`));
        }}
        className="grid gap-3 rounded-xl border border-dashed border-slate-300 p-3 sm:grid-cols-3 dark:border-slate-700"
        noValidate
      >
        <p className="text-sm font-medium text-slate-700 sm:col-span-3 dark:text-slate-300">Tambah pengguna</p>
        <TextInput label="ID" required value={form.username} onChange={(username) => update({ username })} error={errors.username} autoComplete="off" autoCapitalize="none" spellCheck={false} inputClassName="max-sm:text-base" />
        <PasswordInput label="Password" value={form.password} onChange={(password) => update({ password })} error={errors.password} hint={`Minimal ${LOCK_POLICY.minPasswordLength.user} karakter.`} autoComplete="new-password" />
        <PasswordInput label="Ulangi password" value={form.confirm} onChange={(confirmValue) => update({ confirm: confirmValue })} error={errors.confirm} autoComplete="new-password" />
        <div className="sm:col-span-3">
          <Button type="submit" icon={UserPlus} loading={busy}>
            Buat akun pengguna
          </Button>
        </div>
      </form>
    </div>
  );
}

/** Keamanan & login: dipakai di Pengaturan (pengguna) dan Panel Admin; isi menyesuaikan peran akun yang masuk. */
export function SecurityCard() {
  const { account, isAdmin, logo, setLogo, lock } = useLock();
  const toast = useToast();

  return (
    <Card>
      <CardHeader
        title="Keamanan & login"
        description={`Masuk sebagai ${account?.username ?? '-'}${isAdmin ? ' (admin)' : ''}. Akun hanya berlaku di perangkat ini.`}
        icon={ShieldCheck}
        actions={
          <Button variant="secondary" size="sm" icon={LockKeyhole} onClick={lock}>
            Kunci sekarang
          </Button>
        }
      />
      <CardBody className="space-y-6">
        {isAdmin && (
          <>
            <div>
              <p className="mb-2 text-sm font-medium text-slate-700 dark:text-slate-300">Logo halaman login</p>
              <LogoPicker
                logo={logo}
                onChange={async (next) => {
                  const result = await setLogo(next);
                  result.ok ? toast.success(next ? 'Logo login disimpan.' : 'Logo login dihapus.') : toast.error(result.error);
                }}
              />
              <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">Disimpan di perangkat ini saja, tidak ikut ke file backup maupun ke situs publik.</p>
            </div>
            <AccountManager />
          </>
        )}
        <div className="max-w-md">
          <ChangePasswordForm />
        </div>
      </CardBody>
    </Card>
  );
}
