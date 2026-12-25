import { useDocumentTitle } from '../hooks/usePageHelpers.js';
import { PageHeader } from '../components/common/Card.jsx';
import { SecurityCard } from '../components/auth/SecurityCard.jsx';
import { SteamWashTemplateCard } from '../components/templates/SteamWashTemplateCard.jsx';

/** Beranda admin: kelola akun pengguna, logo login, password admin, dan template data. */
export default function AdminPanel() {
  useDocumentTitle('Panel Admin');
  return (
    <div className="space-y-6">
      <PageHeader title="Panel Admin" description="Kelola akun pengguna dan tampilan halaman login. Halaman usaha hanya bisa dibuka lewat akun pengguna." />
      <SecurityCard />
      <SteamWashTemplateCard />
    </div>
  );
}
