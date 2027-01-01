import { cpSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const srcData = resolve(root, 'src/vendor/horadric/data/gamedata.json');
const distData = resolve(root, 'dist/vendor/horadric/data/gamedata.json');
mkdirSync(dirname(distData), { recursive: true });
cpSync(srcData, distData);
