import { describe, expect, it } from 'vitest';
import { CURRENT_VERSION, isNewerVersion, parseSemver } from '../updateChecker';

describe('updateChecker version logic', () => {
  it('parses semantic versions with and without v-prefix', () => {
    expect(parseSemver('v1.10.0')).toEqual({ major: 1, minor: 10, patch: 0 });
    expect(parseSemver('1.9.0')).toEqual({ major: 1, minor: 9, patch: 0 });
    expect(parseSemver('')).toBeNull();
    expect(parseSemver('not-a-version')).toBeNull();
  });

  it('detects minor and patch upgrades', () => {
    expect(isNewerVersion('v1.10.0', '1.9.0')).toBe(true);
    expect(isNewerVersion('v1.9.1', '1.9.0')).toBe(true);
    expect(isNewerVersion('v2.0.0', '1.10.0')).toBe(true);
  });

  it('does not flag equal or older versions as updates', () => {
    expect(isNewerVersion('v1.10.0', '1.10.0')).toBe(false);
    expect(isNewerVersion('v1.9.0', '1.10.0')).toBe(false);
    expect(isNewerVersion('garbage', '1.10.0')).toBe(false);
  });

  it('compares against the bundled CURRENT_VERSION by default', () => {
    expect(CURRENT_VERSION).toBe('1.10.0');
    expect(isNewerVersion('v1.10.0')).toBe(false);
    expect(isNewerVersion('v1.10.1')).toBe(true);
  });
});
