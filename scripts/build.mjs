import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const source = path.join(root, 'frontend');
const output = path.join(root, 'dist');

if (!fs.existsSync(path.join(source, 'index.html'))) throw new Error('Frontend entry point is missing.');
fs.rmSync(output, { recursive: true, force: true });
fs.cpSync(source, output, { recursive: true });
process.stdout.write(`Static frontend built at ${path.relative(root, output)}\n`);
