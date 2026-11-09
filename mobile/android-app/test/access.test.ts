import { describe, expect, it } from 'vitest';
import { allowReaderOperation, readerPathAllowed } from '../src/lib/access';

describe('Android reader permissions', () => {
  it('denies a blocked or expired entitlement confirmed by the server', () => {
    expect(allowReaderOperation({ userId: 'reader-1', name: null, ownerId: null, allowed: false }, 'reader-1')).toBe(false);
  });
  it('never uses another profile identity', () => {
    expect(allowReaderOperation({ userId: 'reader-1', name: null, ownerId: 'owner-1', allowed: true }, 'owner-1')).toBe(false);
  });
  it('allows the authorized same profile', () => {
    expect(allowReaderOperation({ userId: 'reader-1', name: null, ownerId: null, allowed: true }, 'reader-1')).toBe(true);
  });
  it('denies missing validation', () => { expect(allowReaderOperation(null, 'reader-1')).toBe(false); });
  it.each(['/', '/biblioteca', '/livro/bf0f0041-537b-4dd5-9a9d-fd5cc141c91f'])('allows consumption entry %s', path => { expect(readerPathAllowed(path)).toBe(true); });
  it.each(['/precos', '/checkout/success', '/admin', '//acervoplay.app', '/%70recos', 'https://acervoplay.app', '/biblioteca?return=/precos'])('rejects non-reader path %s', path => { expect(readerPathAllowed(path)).toBe(false); });
});