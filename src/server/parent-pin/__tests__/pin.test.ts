import { describe, expect, it } from 'vitest';
import { derivePinHash, pinFields, REAUTH_WINDOW_MS, signedInRecently } from '../pin';

describe('parent PIN', () => {
  it('stores a salted hash that the same PIN and salt reproduce', () => {
    const { pinHash, pinSalt } = pinFields('1234');
    expect(pinHash).toBe(derivePinHash('1234', pinSalt));
    expect(pinHash).not.toBe(derivePinHash('4321', pinSalt));
    expect(pinFields('1234').pinSalt).not.toBe(pinSalt);
  });

  it('accepts a sign-in within the window and refuses an older one', () => {
    const now = Date.parse('2026-12-23T09:00:00Z');
    expect(signedInRecently(now / 1000 - 60, now)).toBe(true);
    expect(signedInRecently((now - REAUTH_WINDOW_MS - 1000) / 1000, now)).toBe(false);
  });

  it('refuses a missing auth_time', () => {
    expect(signedInRecently(undefined, Date.now())).toBe(false);
  });
});
