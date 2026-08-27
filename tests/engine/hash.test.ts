import { describe, expect, it } from 'vitest';
import { sha256 } from '../../src/engine/hash';

describe('sha256', () => {
  it('hashes UTF-8 strings and empty content', async () => {
    await expect(sha256('hello')).resolves.toBe(
      '2cf24dba5fb0a30e26e83b2ac5b9e29e1b161e5c1fa7425e73043362938b9824',
    );
    await expect(sha256('')).resolves.toBe(
      'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
    );
  });

  it('hashes a nonzero-offset byte view exactly', async () => {
    const backing = new Uint8Array([0, 104, 101, 108, 108, 111, 0]);
    await expect(sha256(backing.subarray(1, 6))).resolves.toBe(
      '2cf24dba5fb0a30e26e83b2ac5b9e29e1b161e5c1fa7425e73043362938b9824',
    );
  });
});
