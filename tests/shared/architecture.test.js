/**
 * Module boundaries: a module may import only from src/shared/ and its own folder.
 * Only the composition root (src/composition.js, src/main.js) wires modules together.
 */
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative, resolve, dirname } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const SRC = fileURLToPath(new URL('../../src/', import.meta.url));
const MODULES = ['controller', 'congestion', 'fairness', 'network', 'visualization', 'shared'];

const files = (dir) =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? files(join(dir, e.name)) : e.name.endsWith('.js') ? [join(dir, e.name)] : []);

for (const module of MODULES) {
  test(`${module}/ imports only shared/ and itself`, () => {
    const allowed = module === 'shared' ? ['shared'] : ['shared', module];
    for (const file of files(join(SRC, module))) {
      const source = readFileSync(file, 'utf8');
      for (const [, spec] of source.matchAll(/\bfrom\s+['"]([^'"]+)['"]/g)) {
        if (!spec.startsWith('.')) continue;
        const target = relative(SRC, resolve(dirname(file), spec)).split(/[\\/]/)[0];
        assert.ok(allowed.includes(target), `${relative(SRC, file)} imports ${spec} (module "${target}")`);
      }
    }
  });
}
