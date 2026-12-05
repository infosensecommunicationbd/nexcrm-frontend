// Packages the unpacked `extension/` folder into `public/nexcrm-extension.zip`,
// which the App Vault "Download Extension" button serves. Run it whenever the
// extension source changes so the download never goes stale:
//
//   npm run build:extension
//
// Dependency-free: shells out to the OS archiver (PowerShell `Compress-Archive`
// on Windows, `zip` on macOS/Linux). The archive is built so `manifest.json`
// sits at the zip root — i.e. after the user extracts it, the extracted folder
// is exactly what Chrome's "Load unpacked" expects.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const srcDir = join(root, 'extension');
const outDir = join(root, 'public');
const outZip = join(outDir, 'nexcrm-extension.zip');

const manifestPath = join(srcDir, 'manifest.json');
if (!existsSync(manifestPath)) {
  console.error(`[build-extension] not found: ${manifestPath}`);
  process.exit(1);
}
const { version } = JSON.parse(readFileSync(manifestPath, 'utf8'));

mkdirSync(outDir, { recursive: true });
if (existsSync(outZip)) rmSync(outZip);

try {
  if (process.platform === 'win32') {
    // `-Path <dir>\*` archives the directory CONTENTS (recursively), so the
    // entries are manifest.json, lib/…, icons/… at the archive root.
    const cmd = `Compress-Archive -Path '${join(srcDir, '*')}' -DestinationPath '${outZip}' -Force`;
    execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', cmd], { stdio: 'inherit' });
  } else {
    // Run from inside the dir so paths are stored relative to the root.
    execFileSync('zip', ['-r', '-q', '-X', outZip, '.', '-x', '*.DS_Store', '-x', '__MACOSX*'], {
      cwd: srcDir,
      stdio: 'inherit',
    });
  }
} catch (err) {
  console.error('[build-extension] archiver failed:', err.message);
  if (process.platform !== 'win32') console.error('[build-extension] is the `zip` CLI installed?');
  process.exit(1);
}

if (!existsSync(outZip)) {
  console.error('[build-extension] archive was not produced');
  process.exit(1);
}
const kb = Math.round(statSync(outZip).size / 1024);
console.log(`[build-extension] wrote public/nexcrm-extension.zip — v${version}, ${kb} KB`);
