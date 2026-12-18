/**
 * Deploy ke GitHub Pages (gratis) tanpa dependency tambahan:
 * 1. Build produksi (vite build → dist/)
 * 2. Publikasikan isi dist/ ke branch "gh-pages" di remote "origin"
 *
 * Pakai: npm run deploy
 * Syarat: project sudah punya remote origin di GitHub & sudah login git.
 */
import { execFileSync, execSync } from 'node:child_process';
import { existsSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const root = process.cwd();
const dist = join(root, 'dist');

/** Jalankan git dengan argumen terpisah (aman dari masalah kutip di Windows). */
const git = (args, cwd = root, inherit = true) =>
  execFileSync('git', args, { cwd, stdio: inherit ? 'inherit' : 'pipe', encoding: 'utf8' });

/** Baca nilai git config dari repo utama; kosong bila belum diatur. */
function readGitConfig(key) {
  try {
    return git(['config', '--get', key], root, false).trim();
  } catch {
    return '';
  }
}

function main() {
  let remote;
  try {
    remote = git(['remote', 'get-url', 'origin'], root, false).trim();
  } catch {
    console.error('✖ Remote "origin" belum ada. Hubungkan dulu: git remote add origin https://github.com/<user>/<repo>.git');
    process.exit(1);
  }

  console.log('▶ Build produksi…');
  execSync('npm run build', { cwd: root, stdio: 'inherit' });
  if (!existsSync(join(dist, 'index.html'))) {
    console.error('✖ Build gagal: dist/index.html tidak ditemukan.');
    process.exit(1);
  }

  // .nojekyll: cegah GitHub Pages mengabaikan file/folder berawalan "_".
  writeFileSync(join(dist, '.nojekyll'), '');
  rmSync(join(dist, '.git'), { recursive: true, force: true });

  console.log(`▶ Publikasi dist/ ke branch gh-pages di ${remote}`);
  try {
    git(['init', '-q'], dist);
    git(['checkout', '-q', '-b', 'gh-pages'], dist);
    // Repo sementara di dist/ tidak mewarisi config lokal repo utama → salin identitasnya.
    git(['config', 'user.name', readGitConfig('user.name') || 'HPP Deploy'], dist);
    git(['config', 'user.email', readGitConfig('user.email') || 'deploy@localhost'], dist);
    git(['add', '-A'], dist);
    git(['commit', '-q', '-m', `Deploy ${new Date().toISOString()}`], dist);
    git(['push', '-f', remote, 'gh-pages'], dist);
  } finally {
    rmSync(join(dist, '.git'), { recursive: true, force: true });
  }
  console.log('✔ Selesai. Aktifkan sekali di GitHub: Settings → Pages → Source: Deploy from a branch → gh-pages / (root).');
}

main();
