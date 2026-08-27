import { describe, expect, it } from 'vitest';
import { isSecretEnvironmentFile } from '../../src/background/export-policy';

describe('environment export policy', () => {
  it('identifies secret-bearing environment files', () => {
    expect(isSecretEnvironmentFile('.env')).toBe(true);
    expect(isSecretEnvironmentFile('.env.local')).toBe(true);
    expect(isSecretEnvironmentFile('config/.env.production')).toBe(true);
  });

  it('allows safe example environment templates', () => {
    expect(isSecretEnvironmentFile('.env.example')).toBe(false);
    expect(isSecretEnvironmentFile('.env.sample')).toBe(false);
    expect(isSecretEnvironmentFile('.env.template')).toBe(false);
    expect(isSecretEnvironmentFile('src/config.ts')).toBe(false);
  });
});
