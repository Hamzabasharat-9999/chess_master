import { cp, mkdir, readdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const sourceRoot = path.join(root, 'node_modules', 'stockfish');
const targetRoot = path.join(root, 'public', 'stockfish');
const wanted = new Set(['stockfish-19-lite-single.js', 'stockfish-19-lite-single.wasm']);

async function findFiles(directory) {
  const found = [];
  async function walk(current) {
    let entries;
    try { entries = await readdir(current, { withFileTypes: true }); } catch { return; }
    for (const entry of entries) {
      const fullPath = path.join(current, entry.name);
      if (entry.isDirectory()) await walk(fullPath);
      else if (wanted.has(entry.name)) found.push(fullPath);
    }
  }
  await walk(directory);
  return found;
}

try {
  const files = await findFiles(sourceRoot);
  for (const name of wanted) {
    const source = files.find((file) => path.basename(file) === name);
    if (!source) throw new Error(`Could not find ${name} in the installed stockfish package. Check that the stockfish package installed correctly.`);
    await mkdir(targetRoot, { recursive: true });
    await cp(source, path.join(targetRoot, name));
  }
  console.log('Stockfish single-threaded engine copied to public/stockfish.');
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
