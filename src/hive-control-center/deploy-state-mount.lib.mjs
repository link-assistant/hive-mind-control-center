import path from 'node:path';

export const PERSISTENT_STATE_TARGET = '/home/box/.hive-mind';

export const persistentStateMount = (stateDir) => {
  const source = path.resolve(stateDir, 'hive');
  return {
    name: 'hive',
    source,
    target: PERSISTENT_STATE_TARGET,
    separatePath: source,
  };
};

export const findPersistentStateMount = (mounts, stateDir) => {
  if (!Array.isArray(mounts)) return null;
  const expectedSource = path.resolve(stateDir, 'hive');
  return (
    mounts.find(
      (mount) =>
        mount?.Destination === PERSISTENT_STATE_TARGET &&
        mount?.Type === 'bind' &&
        typeof mount?.Source === 'string' &&
        path.resolve(mount.Source) === expectedSource
    ) ?? null
  );
};
