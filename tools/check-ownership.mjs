#!/usr/bin/env node
/**
 * Fails if the current branch changed files outside the directories it owns
 * (see tools/ownership.json). Run before opening a pull request:
 *   npm run check-ownership              compare with main
 *   npm run check-ownership -- develop   compare with another base branch
 */
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trim();
const { branches } = JSON.parse(readFileSync(new URL('./ownership.json', import.meta.url), 'utf8'));

const base = process.argv[2] ?? 'main';
const branch = git('rev-parse', '--abbrev-ref', 'HEAD');
const owned = branches[branch];
if (!owned) {
  console.log(`Branch "${branch}" is not a feature branch; nothing to check.`);
  process.exit(0);
}

const mergeBase = git('merge-base', base, 'HEAD');
const changed = git('diff', '--name-only', mergeBase, 'HEAD').split('\n').filter(Boolean);
const uncommitted = git('status', '--porcelain').split('\n').filter(Boolean).map((l) => l.slice(3));
const outside = [...new Set([...changed, ...uncommitted])].filter((f) => !owned.some((p) => f === p || f.startsWith(p)));

if (outside.length === 0) {
  console.log(`OK: ${branch} only touches ${owned.join(', ')}`);
} else {
  console.error(`${branch} changes files it does not own:\n  ${outside.join('\n  ')}`);
  console.error('Move shared-interface changes to a separate "shared:" pull request (docs/INTEGRATION.md).');
  process.exit(1);
}
