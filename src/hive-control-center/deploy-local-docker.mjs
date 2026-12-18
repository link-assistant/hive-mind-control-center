#!/usr/bin/env node

// Local Docker deployment entry point.
//
// This wrapper deliberately reuses deploy-docker.mjs: the remote deploy's SSH,
// jump-host, reboot, swap, and backup steps are host provisioning, not part of
// the container deployment itself. Everything that actually builds and runs the
// hive-mind container stays in deploy-docker.mjs, so local and remote get the
// same image, setup, verification, and failure handling.
//
// Local mode differs only in where persistent host state lives:
//   remote: /root/.hive-mind
//   local:  ~/.hive-mind (override with --state-dir or HIVE_MIND_STATE_DIR)
//
// On macOS, Docker Desktop maps bind-mount ownership for the container user.
// On Linux, a non-root deploy uses a short-lived root container to chown the
// state directory, so no sudo is required. See chownHostState in deploy-docker.mjs.

import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const inputArgs = process.argv.slice(2);

const hasFlag = (name) => inputArgs.some((arg) => arg === `--${name}` || arg.startsWith(`--${name}=`));
const argValue = (name) => {
  const exact = `--${name}`;
  for (let i = 0; i < inputArgs.length; i++) {
    const arg = inputArgs[i];
    if (arg === exact) return inputArgs[i + 1] || '';
    if (arg.startsWith(`${exact}=`)) return arg.slice(exact.length + 1);
  }
  return '';
};

if (hasFlag('help') || inputArgs.includes('-h')) {
  console.log(`Usage: node deploy-local-docker.mjs [deploy-docker options]

Runs deploy-docker.mjs against the local Docker daemon. Defaults:
  --image-variant plain        simplest local image; still supports Docker
                               isolation by mounting the host daemon socket
  --isolation-mode dind        only when the dind image is selected
  --state-dir ~/.hive-mind     persistent config/auth and bot state (hive/ is
                               mounted at /home/box/.hive-mind)
  --shell-helper-path ~/.local/bin/hive-mind-shell

Auth mounts (each accepts "host", "separate", or a custom path):
  --gh-auth separate           default: ~/.hive-mind/gh, never the host token
  --claude-auth host           default on macOS: share ~/.claude
  --claude-json-auth host      default on macOS: share ~/.claude.json
  --codex-auth host            default on macOS: share ~/.codex
  --antigravity-auth separate  default: ~/.hive-mind/antigravity-cli
  --auth-mode host|separate    change the default for every tool at once

Host mode for claude/codex shares the host login/config but overlays the audited
agents, plugins, skills, commands, rules and prompts dirs with writable state
paths, so the bot's minimal-config audit cannot read or repair host entries.

Local plain deployments mount /var/run/docker.sock, so the bot's
--isolation docker tasks run on the host daemon. This gives the bot host
Docker control; omit Docker isolation for tasks that must not have it. If the
separate gh auth is logged out, the deploy copies the host git user.name and
user.email for commits; pushing still needs a container gh login.

Linux and remote deployments default claude/codex to "separate" so the deploy
never changes ownership of your real home-directory credentials. Use
--auth-mode host (or per-tool --*-auth host) only if box (UID 1001) can write
those host paths.

The remote-only options (--server-*, --jump-*, --verify-reboot, backups) are not
accepted here; this wrapper never contacts a server and never reboots the host.

macOS: MTProxy is not supported locally because its MSS rules require Linux
iptables. Use a Linux host for the proxy.`);
  process.exit(0);
}

const unsupportedArgs = ['server-ip', 'server-user', 'server-pass', 'jump-host', 'jump-user', 'jump-pass', 'jump-port', 'verify-reboot', 'reset-swap', 'force-unready'];
const presentUnsupported = unsupportedArgs.filter((name) => hasFlag(name));
if (presentUnsupported.length) {
  console.error(`>>> ERROR: local deployment does not accept remote-only options: ${presentUnsupported.map((name) => `--${name}`).join(', ')}`);
  process.exit(1);
}

if (process.platform !== 'darwin' && process.platform !== 'linux') {
  console.error(`>>> ERROR: local deployment supports macOS and Linux only (this is ${process.platform}).`);
  process.exit(1);
}

if (process.platform === 'darwin' && (hasFlag('mtproxy') || hasFlag('mtproxy-only') || hasFlag('mtproxy-update') || hasFlag('verify-mtproxy'))) {
  console.error('>>> ERROR: MTProxy requires Linux iptables and is not supported by local macOS Docker.');
  console.error('>>>        Deploy the bot without the proxy locally, or run it on Ubuntu/Linux.');
  process.exit(1);
}

const envFile = path.join(scriptDir, '.lenv');
if (!fs.existsSync(envFile)) {
  console.error(`>>> ERROR: ${envFile} is missing. Copy .lenv.example to .lenv and fill in the bot configuration first.`);
  process.exit(1);
}

const docker = spawnSync('docker', ['info', '--format', '{{.ServerVersion}}'], { encoding: 'utf8' });
if (docker.status !== 0) {
  console.error('>>> ERROR: Docker is not available or the local daemon is not running.');
  if (docker.stderr) console.error(`>>>        ${docker.stderr.trim()}`);
  process.exit(1);
}

const stateDir = path.resolve(argValue('state-dir') || process.env.HIVE_MIND_STATE_DIR || path.join(os.homedir(), '.hive-mind'));
const helperPath = path.resolve(argValue('shell-helper-path') || process.env.HIVE_MIND_SHELL_HELPER_PATH || path.join(os.homedir(), '.local', 'bin', 'hive-mind-shell'));
fs.mkdirSync(stateDir, { recursive: true });

const forwarded = [];
if (!hasFlag('local')) forwarded.push('--local');
if (!hasFlag('image-variant') && !hasFlag('image')) forwarded.push('--image-variant', 'plain');
if (!hasFlag('state-dir')) forwarded.push('--state-dir', stateDir);
if (!hasFlag('shell-helper-path')) forwarded.push('--shell-helper-path', helperPath);
if ((argValue('image-variant') || (hasFlag('image') ? '' : 'plain')) === 'dind' && !hasFlag('isolation-mode')) {
  // DooD needs writable /home/box on the host. Locally, default the dind image
  // to its self-contained nested daemon instead of surprising the user with a
  // /home/box permission guard.
  forwarded.push('--isolation-mode', 'dind');
}

console.log('>>> Local Docker deployment');
console.log(`>>> Platform: ${process.platform} ${process.arch}`);
console.log(`>>> Docker: ${String(docker.stdout || '').trim()}`);
console.log(`>>> State: ${stateDir}`);
console.log(`>>> Shell helper: ${helperPath}`);

const child = spawnSync(process.execPath, [path.join(scriptDir, 'deploy-docker.mjs'), ...forwarded, ...inputArgs], {
  cwd: scriptDir,
  stdio: 'inherit',
  env: {
    ...process.env,
    HIVE_MIND_LOCAL: '1',
    HIVE_MIND_STATE_DIR: stateDir,
    HIVE_MIND_SHELL_HELPER_PATH: helperPath,
  },
});

if (child.error) {
  console.error(`>>> ERROR: could not start deploy-docker.mjs: ${child.error.message}`);
  process.exit(1);
}
process.exit(child.status ?? 1);
