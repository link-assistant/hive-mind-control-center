import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'test-anywhere';
import {
  PERSISTENT_STATE_TARGET,
  findPersistentStateMount,
  persistentStateMount,
} from '../src/hive-control-center/deploy-state-mount.lib.mjs';

const sourceRoot = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  '..',
  'src',
  'hive-control-center'
);

const rootInspect = (mount) => ({
  Type: 'bind',
  Source: mount.source,
  Destination: mount.target,
});

describe('persistent Docker state mount', () => {
  it('maps the host hive directory onto the container hive-mind state path', () => {
    const mount = persistentStateMount('/host/.hive-mind');
    const expectedSource = path.resolve('/host/.hive-mind', 'hive');

    expect(mount).toEqual({
      name: 'hive',
      source: expectedSource,
      target: '/home/box/.hive-mind',
      separatePath: expectedSource,
    });
    expect(PERSISTENT_STATE_TARGET).toBe('/home/box/.hive-mind');
    expect(
      '/home/box/.hive-mind/state/solve-locks'.startsWith(`${mount.target}/`)
    ).toBe(true);
  });

  it('recognizes the root-container bind that backs solve-locks', () => {
    const stateDir = path.resolve('/host/.hive-mind');
    const mount = persistentStateMount(stateDir);

    expect(findPersistentStateMount([rootInspect(mount)], stateDir)).toEqual(
      rootInspect(mount)
    );
  });

  it('rejects missing, overlay, volume, and wrong-source state mounts', () => {
    const stateDir = path.resolve('/host/.hive-mind');
    const mount = persistentStateMount(stateDir);
    const valid = rootInspect(mount);

    expect(findPersistentStateMount([], stateDir)).toBeNull();
    expect(findPersistentStateMount(null, stateDir)).toBeNull();
    expect(
      findPersistentStateMount([{ ...valid, Type: 'overlay' }], stateDir)
    ).toBeNull();
    expect(
      findPersistentStateMount(
        [{ ...valid, Type: 'volume', Source: 'state-volume' }],
        stateDir
      )
    ).toBeNull();
    expect(
      findPersistentStateMount(
        [{ ...valid, Source: path.join(stateDir, 'other') }],
        stateDir
      )
    ).toBeNull();
    expect(
      findPersistentStateMount(
        [{ ...valid, Destination: '/home/box/.hive-mind-old' }],
        stateDir
      )
    ).toBeNull();
  });

  it('wires and verifies the state mount in deploy-docker', () => {
    const deployDocker = readFileSync(
      path.join(sourceRoot, 'deploy-docker.mjs'),
      'utf8'
    );

    expect(deployDocker).toContain('persistentStateMount(STATE_DIR)');
    expect(deployDocker).toContain('...ALL_AUTH_MOUNTS, STATE_MOUNT');
    expect(deployDocker).toContain(
      'findPersistentStateMount(stateContainer?.Mounts, STATE_DIR)'
    );
    expect(deployDocker).toContain(
      'final container lacks the required bind mount'
    );
  });

  it('copies the state-mount module for every remote deploy staging path', () => {
    const remoteDeploy = readFileSync(
      path.join(sourceRoot, 'deploy-remote-docker.mjs'),
      'utf8'
    );
    const copies = remoteDeploy.match(
      /scp\(resolve\(__dirname, 'deploy-state-mount\.lib\.mjs'\)/g
    );

    expect(copies ? copies.length : 0).toBe(3);
  });
});
