#!/usr/bin/env node
import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(fileURLToPath(import.meta.url), '..', '..');
const cli = resolve(root, 'node_modules/electron-builder/cli.js');
const config = resolve(root, 'electron-builder.yml');

const result = spawnSync(process.execPath, [cli, '--config', config, '--win', '--linux', '--x64'], {
  cwd: root,
  stdio: 'inherit',
});

if (result.error) {
  console.error(result.error);
  process.exit(1);
}
process.exit(result.status ?? 1);
