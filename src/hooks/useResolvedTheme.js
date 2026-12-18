import { useEffect, useState } from 'react';

const query = () => window.matchMedia('(prefers-color-scheme: dark)');

/**
 * Terapkan tema ke <html> (kelas "dark") dan kembalikan tema efektif.
 * @param {'light'|'dark'|'system'} theme
 * @returns {'light'|'dark'}
 */
export function useResolvedTheme(theme) {
  const [systemDark, setSystemDark] = useState(() => query().matches);

  useEffect(() => {
    const media = query();
    const handler = (event) => setSystemDark(event.matches);
    media.addEventListener('change', handler);
    return () => media.removeEventListener('change', handler);
  }, []);

  const resolved = theme === 'dark' || (theme === 'system' && systemDark) ? 'dark' : 'light';

  useEffect(() => {
    document.documentElement.classList.toggle('dark', resolved === 'dark');
    document.querySelectorAll('meta[name="theme-color"]').forEach((meta) => {
      meta.setAttribute('content', resolved === 'dark' ? '#0f172a' : '#ffffff');
    });
  }, [resolved]);

  return resolved;
}
