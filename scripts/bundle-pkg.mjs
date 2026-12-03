import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');

const outDist = path.join(root, 'dist');
fs.rmSync(outDist, { recursive: true, force: true });
fs.mkdirSync(outDist, { recursive: true });

fs.cpSync(path.join(root, 'packages', 'server', 'dist'), path.join(outDist, 'server'), { recursive: true });
fs.cpSync(path.join(root, 'packages', 'web', 'dist'), path.join(outDist, 'web'), { recursive: true });

console.log('[bundle-pkg] Bundled dist/server and dist/web cleanly.');
