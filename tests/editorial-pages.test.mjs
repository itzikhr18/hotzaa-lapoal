import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';

const read = file => readFile(new URL('../' + file, import.meta.url), 'utf8');

async function walk(dir) {
  const out = [];
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...await walk(full));
    else out.push(full);
  }
  return out;
}

test('editorial and corrections pages exist, state the no-lawyer position and use editor@', async () => {
  const editorial = await read('src/pages/editorial-policy/index.astro');
  const corrections = await read('src/pages/corrections/index.astro');
  assert.match(editorial, /אינו משרד עורכי דין/);
  assert.match(editorial, /בינה מלאכותית/);
  assert.match(editorial, /לא הושלמה/);
  assert.match(corrections, /editor@hotzaa-lapoal\.info/);
  const footer = await read('src/components/Footer.astro');
  assert.match(footer, /\/editorial-policy\//);
  assert.match(footer, /\/corrections\//);
});

test('legal@ is no longer used anywhere in site source', async () => {
  for (const file of await walk('src')) {
    assert.doesNotMatch(await readFile(file, 'utf8'), /legal@/, file);
  }
});

test('the sources-checked label needs its own sources and an explicit date, never updateDate', async () => {
  const layout = await read('src/layouts/GuideLayout.astro');
  assert.match(layout, /showSourcesChecked = !usesGeneralSources && !!sourcesCheckedDate/);
  assert.doesNotMatch(layout, /sourcesCheckedDate\s*=\s*updateDate/);
});
