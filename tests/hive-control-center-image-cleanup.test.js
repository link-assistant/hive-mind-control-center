import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'test-anywhere';

const deployDocker = readFileSync(
  path.join(
    path.dirname(fileURLToPath(import.meta.url)),
    '..',
    'src',
    'hive-control-center',
    'deploy-docker.mjs'
  ),
  'utf8'
);

describe('hive-mind deploy image cleanup', () => {
  it('removes stale active-repo tags for plain and dind variants', () => {
    expect(deployDocker).not.toContain(
      'if (VARIANT.supportsIsolationModes && RESOLVED_VERSION)'
    );
    expect(deployDocker).toContain(
      "nextStep('Removing old version tags of active hive-mind variant')"
    );
    expect(deployDocker).toContain(
      "const keepTags = new Set(['latest', ACTIVE_TAG])"
    );
    expect(deployDocker).toContain(
      'if (RESOLVED_VERSION) keepTags.add(RESOLVED_VERSION)'
    );
  });

  it('removes old hive-mind images locally while preserving running images', () => {
    expect(deployDocker).toContain(
      "nextStep('Local mode: reclaiming previous hive-mind images')"
    );
    expect(deployDocker).toContain(
      "--filter 'label=org.opencontainers.image.title=hive-mind'"
    );
    expect(deployDocker).toContain('for c in $(docker ps -q)');
    expect(deployDocker).toContain('case "$id" in "$k"*) match=1;; esac');
    expect(deployDocker).toContain('docker rmi -f "$id"');
    expect(deployDocker).toContain(
      '...Object.values(VARIANTS).map((v) => stripTag(v.image))'
    );
    expect(deployDocker).toContain('const localKeepRefs = [');
    expect(deployDocker).toContain(
      '...(RESOLVED_VERSION ? [`${ACTIVE_REPO}:${RESOLVED_VERSION}`] : []),'
    );
  });
});
