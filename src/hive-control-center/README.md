# Hive Control Center operational tooling

This directory contains the operational scripts imported from the local
`hive-control-center` workspace: deployment, diagnostics, recovery, and
auto-fix tooling for the hive-mind host and its optional MTProto proxy.

## Layout

- `deploy-local-docker.mjs`: local Docker deployment entry point (macOS and Linux).
- `deploy-docker.mjs`: shared Docker deployment core, also runnable directly on a host.
- `deploy-remote-docker.mjs`: remote deployment over SSH/SFTP.
- `update-docker.mjs`: update the running hive-mind container and restart the bot.
- `diagnose-mtproxy.mjs`: end-to-end Telegram MTProto proxy diagnostics, including API text verification.
- `scripts/mtproxy/`: mjs parsers for app config, sockets, pcap, known-good profiles, API tests, and the proxy configuration matrix.
- `scripts/mtproxy/proxy-matrix.mjs`: redeploys and tests multiple proxy configurations, then keeps the best one.
- `auto-fix/`: host diagnostics and cleanup helpers.
- `docs/DEPLOY.md`: deployment and recovery runbook.
- `docs/MTProxy-MATRIX.md`: per-network proxy configuration matrix and selection logic.
- `docs/MTProxy-CONFIG-COVERAGE.md`: every MTProxy/deployment option and its tested status.
- `.lenv.example`: configuration template; copy it to `.lenv` and fill in values.

## Usage

Run these commands from this directory so relative paths resolve:

```bash
cp .lenv.example .lenv
node deploy-local-docker.mjs
node deploy-remote-docker.mjs --mtproxy-only --mtproxy-update --verify-mtproxy
./diagnose-mtproxy.mjs --capture --restart-telegram --strict
TELEGRAM_ENV_FILE=/path/to/telegram.env ./diagnose-mtproxy.mjs --api-test --media-seconds 0
TELEGRAM_ENV_FILE=/path/to/telegram.env ./diagnose-mtproxy.mjs --api-media --media-seconds 0
node scripts/mtproxy/proxy-matrix.mjs --list
TELEGRAM_ENV_FILE=/path/to/telegram.env node scripts/mtproxy/proxy-matrix.mjs
node auto-fix.mjs --disk-report
```

Local deployment runs `deploy-docker.mjs` against the local Docker daemon,
without SSH, jump hosts, host reboots, swap provisioning, or server backups. It
defaults to the simpler `plain` image and stores persistent bot state in
`~/.hive-mind` (override with `--state-dir`); `hive/` is bind-mounted at
`/home/box/.hive-mind` and verified by the deploy so Docker-isolated tasks keep
access to persistent `state/solve-locks`, logs and locks. The local plain container mounts
the host Docker socket, so `--isolation docker` tasks run on the host daemon
(the bot therefore has host Docker control). Use `--image-variant dind` for a
self-contained nested daemon; local dind defaults to that mode so macOS does not
need a writable `/home/box`. If `gh` is still logged out, the deploy copies the
host `user.name`/`user.email` into the container so isolated tasks pass their
git identity preflight; pushing and opening PRs still need a container `gh`
login. MTProxy is not supported by local
macOS deployment because its MSS rules require Linux iptables.

Auth mounts are selectable per tool with `--auth-mode host|separate` and
`--gh-auth`, `--claude-auth`, `--claude-json-auth`, `--codex-auth`, and
`--antigravity-auth` (`host`, `separate`, or a custom path). Defaults keep `gh`
isolated in `~/.hive-mind/gh`; claude/codex share the host login and config on
macOS and stay separate on Linux/remote. In host mode the audited agent, plugin,
skill, command and rules dirs are overlaid with writable state paths, so the
bot's config audit never reads or repairs the host's custom entries. This avoids
exposing the host `gh` token to the container while allowing a container-only
token without repository deletion.

Normal auto-fix runs print container disk use by task, including the container,
its `start-command` execution UUID and the GitHub issue or pull request. The
`--disk-report` mode adds images, volumes and host directories and writes
`data/disk-usage-*.json`.

If direct SSH to `SERVER_IP` is blocked, set `JUMP_HOST`, `JUMP_USER` and
`JUMP_PASS` in `.lenv` (optionally `JUMP_PORT`); auto-fix then reaches
`SERVER_IP` through that host automatically. The jump password is passed to
`sshpass` through the environment and is never printed.

Diagnostics are written to `data/diagnostics/` by default; the disk report is
written to `data/disk-usage-*.json`. Do not commit
`.lenv`, logs, captures, generated data, or server snapshots.

## Security

- `.lenv` contains SSH credentials and must stay local.
- Telegram bot tokens and MTProto secrets must never be printed or committed.
- The known-good profile stores only a secret hash, not the secret itself.
- Prefer the mjs helpers; do not add Python to these workflows.
