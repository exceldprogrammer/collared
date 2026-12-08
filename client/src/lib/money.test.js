import { describe, it, expect } from 'vitest';
import { parseNairaToKobo, koboToNairaInput } from './money.js';

describe('admin price parsing', () => {
  it('parses naira text to whole kobo without floats', () => {
    expect(parseNairaToKobo('8500')).toBe(850000);
    expect(parseNairaToKobo('₦8,500.5')).toBe(850050);
    expect(parseNairaToKobo('0.29')).toBe(29);
    expect(parseNairaToKobo('8500.555')).toBeNull();
    expect(parseNairaToKobo('-5')).toBeNull();
    expect(parseNairaToKobo('abc')).toBeNull();
  });

  it('round-trips kobo to the input format', () => {
    expect(koboToNairaInput(850000)).toBe('8500');
    expect(koboToNairaInput(850050)).toBe('8500.50');
    expect(parseNairaToKobo(koboToNairaInput(123456))).toBe(123456);
  });
});
