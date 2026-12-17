import { describe, it, expect } from 'vitest';
import { normPhone, toLatinDigits } from './digits';

describe('toLatinDigits', () => {
  it('turns Marathi digits into English ones and keeps the rest', () => {
    expect(toLatinDigits('१२०')).toBe('120');
    expect(toLatinDigits('अ-१ B2')).toBe('अ-1 B2');
    expect(toLatinDigits(42)).toBe('42');
    expect(toLatinDigits(null)).toBe('');
  });
});

describe('normPhone', () => {
  it('keeps the last 10 digits, whatever the formatting', () => {
    expect(normPhone('+91 98765-43210')).toBe('9876543210');
    expect(normPhone('09876543210')).toBe('9876543210');
    expect(normPhone('९८७६५४३२१०')).toBe('9876543210');
  });
  it('rejects numbers that are too short', () => {
    expect(normPhone('12345')).toBe('');
    expect(normPhone('')).toBe('');
  });
});
