import { useAppData } from '../../context/AppDataContext.jsx';

/**
 * Palet grafik (urutan kategorikal tetap, aman buta warna — divalidasi skill dataviz)
 * dan warna status yang terpisah dari warna seri. Mode gelap memakai langkah warna sendiri.
 */
const PALETTES = {
  light: {
    series: ['#257de0', '#f47230', '#00b894', '#f2a600'],
    good: '#059669',
    warning: '#d97706',
    critical: '#dc2626',
    grid: '#e2e8f0',
    axis: '#cbd5e1',
    text: '#475569',
    tooltipBg: '#ffffff',
    tooltipBorder: '#e2e8f0',
    tooltipText: '#0f172a',
    cursor: 'rgba(15, 23, 42, 0.05)',
    surface: '#ffffff',
  },
  dark: {
    series: ['#338ced', '#e76624', '#00a888', '#d28e05'],
    good: '#34d399',
    warning: '#fbbf24',
    critical: '#f87171',
    grid: '#1e293b',
    axis: '#334155',
    text: '#94a3b8',
    tooltipBg: '#0f172a',
    tooltipBorder: '#334155',
    tooltipText: '#f1f5f9',
    cursor: 'rgba(148, 163, 184, 0.08)',
    surface: '#0f172a',
  },
};

export function useChartTheme() {
  const { resolvedTheme } = useAppData();
  return PALETTES[resolvedTheme] || PALETTES.light;
}

export const STATUS_COLOR_KEY = { loss: 'critical', thin: 'warning', healthy: 'good', unknown: 'axis' };
