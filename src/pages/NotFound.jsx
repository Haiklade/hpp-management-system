import { Compass, House } from 'lucide-react';
import { EmptyState } from '../components/common/Feedback.jsx';
import { ButtonLink } from '../components/common/Button.jsx';
import { useDocumentTitle } from '../hooks/usePageHelpers.js';

export default function NotFound() {
  useDocumentTitle('Halaman tidak ditemukan');
  return (
    <div className="card">
      <EmptyState
        icon={Compass}
        title="Halaman tidak ditemukan"
        description="Alamat yang Anda buka tidak tersedia. Gunakan menu navigasi untuk kembali."
        action={
          <ButtonLink to="/" icon={House}>
            Kembali ke Dashboard
          </ButtonLink>
        }
      />
    </div>
  );
}
