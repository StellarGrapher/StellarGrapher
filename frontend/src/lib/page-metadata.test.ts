import { describe, expect, it } from 'vitest';
import { buildPageTitle } from './page-metadata';

describe('buildPageTitle', () => {
  it('includes the network label in the title for a known network', () => {
    const title = buildPageTitle('Dashboard', 'Mainnet');
    expect(title).toContain('Mainnet');
    expect(title).toContain('Dashboard');
  });

  it('falls back to the plain title when the network is undefined', () => {
    const title = buildPageTitle('Dashboard', undefined);
    expect(title).toBe('Dashboard');
    expect(title).not.toContain('—');
    expect(title).not.toContain('-');
  });

  it('falls back to the plain title when the network is absent', () => {
    const title = buildPageTitle('Dashboard');
    expect(title).toBe('Dashboard');
    expect(title).not.toContain('—');
    expect(title).not.toContain('-');
  });

  it('falls back to the plain title when the network label is empty', () => {
    const title = buildPageTitle('Dashboard', '');
    expect(title).toBe('Dashboard');
    expect(title).not.toContain('—');
  });

  it('falls back to the plain title when the network label is whitespace only', () => {
    const title = buildPageTitle('Dashboard', '   ');
    expect(title).toBe('Dashboard');
    expect(title).not.toContain('—');
  });

  it('trims the network label before composing the title', () => {
    const title = buildPageTitle('Dashboard', '  Testnet  ');
    expect(title).toContain('Testnet');
    expect(title).not.toContain('  Testnet  ');
  });
});