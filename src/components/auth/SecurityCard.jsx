import { useState } from 'react';
import { KeyRound, LockKeyhole, ShieldCheck } from 'lucide-react';
import { useLock } from '../../context/LockContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { Card, CardBody, CardHeader } from '../common/Card.jsx';
import { Button } from '../common/Button.jsx';
import { LogoPicker, PasswordInput } from './AppLock.jsx';

const EMPTY = { current: '', password: '', confirm: '' };

/** Pengaturan → Keamanan & login: logo halaman login, ganti password, kunci sekarang. */
export function SecurityCard() {
  const { username, logo, setLogo, changePassword, lock } = useLock();
  const toast = useToast();
  const [form, setForm] = useState(EMPTY);
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);

  const update = (patch) => {
    setForm((current) => ({ ...current, ...patch }));
    setErrors({});
  };

  // Form terpisah dari form Pengaturan (tidak ikut tombol "Simpan pengaturan").
  const submit = async (event) => {
    event.preventDefault();
    setBusy(true);
    const result = await changePassword(form);
    setBusy(false);
    if (!result.ok) {
      setErrors(result.errors);
      return;
    }
    setForm(EMPTY);
    toast.success('Password diganti.');
  };

  return (
    <Card>
      <CardHeader
        title="Keamanan & login"
        description={`Masuk sebagai ${username}. Kunci hanya berlaku di perangkat ini.`}
        icon={ShieldCheck}
        actions={
          <Button variant="secondary" size="sm" icon={LockKeyhole} onClick={lock}>
            Kunci sekarang
          </Button>
        }
      />
      <CardBody className="grid gap-6 md:grid-cols-2">
        <div>
          <p className="mb-2 text-sm font-medium text-slate-700 dark:text-slate-300">Logo halaman login</p>
          <LogoPicker
            logo={logo}
            onChange={(next) => {
              setLogo(next);
              toast.success(next ? 'Logo login disimpan.' : 'Logo login dihapus.');
            }}
          />
          <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">Disimpan di perangkat ini saja, tidak ikut ke file backup maupun ke situs publik.</p>
        </div>
        <form onSubmit={submit} className="space-y-3" noValidate>
          <p className="text-sm font-medium text-slate-700 dark:text-slate-300">Ganti password</p>
          <PasswordInput label="Password lama" value={form.current} onChange={(current) => update({ current })} error={errors.current} autoComplete="current-password" />
          <PasswordInput label="Password baru" value={form.password} onChange={(password) => update({ password })} error={errors.password} autoComplete="new-password" />
          <PasswordInput label="Ulangi password baru" value={form.confirm} onChange={(confirm) => update({ confirm })} error={errors.confirm} autoComplete="new-password" />
          <Button type="submit" icon={KeyRound} loading={busy}>
            Ganti password
          </Button>
        </form>
      </CardBody>
    </Card>
  );
}
