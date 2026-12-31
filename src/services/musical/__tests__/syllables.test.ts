import { describe, expect, it } from 'vitest';
import { countSyllables, countWordSyllables, syllablesPerLine } from '../syllables';

describe('syllable counter (heuristic)', () => {
  it('counts vowel groups per word', () => {
    expect(countWordSyllables('hello')).toBe(2);
    expect(countWordSyllables('world')).toBe(1);
    expect(countWordSyllables('wonderland')).toBe(3);
    expect(countWordSyllables('rabbit')).toBe(2);
    expect(countWordSyllables('letter')).toBe(2);
    expect(countWordSyllables('lettergrepen')).toBe(4);
  });

  it('handles Dutch vowel combinations as one group', () => {
    expect(countWordSyllables('meid')).toBe(1);
    expect(countWordSyllables('huis')).toBe(1);
    expect(countWordSyllables('broek')).toBe(1);
    expect(countWordSyllables('mooi')).toBe(1);
    expect(countWordSyllables('blauw')).toBe(1);
    expect(countWordSyllables('goed')).toBe(1);
    expect(countWordSyllables('tee')).toBe(1);
  });

  it('applies the silent final e rule', () => {
    expect(countWordSyllables('make')).toBe(1);
    expect(countWordSyllables('Alice')).toBe(2);
    expect(countWordSyllables('hope')).toBe(1);
    // Short words and syllabic -le endings keep their e
    expect(countWordSyllables('the')).toBe(1);
    expect(countWordSyllables('de')).toBe(1);
    expect(countWordSyllables('little')).toBe(2);
    expect(countWordSyllables('table')).toBe(2);
    expect(countWordSyllables('blue')).toBe(1);
  });

  it('treats word-initial y as a consonant and mid-word y as a vowel', () => {
    expect(countWordSyllables('yes')).toBe(1);
    expect(countWordSyllables('yellow')).toBe(2);
    expect(countWordSyllables('rhythm')).toBe(1);
    expect(countWordSyllables('happy')).toBe(2);
    expect(countWordSyllables('boy')).toBe(1);
  });

  it('returns 0 for strings without letters', () => {
    expect(countWordSyllables('')).toBe(0);
    expect(countWordSyllables('123')).toBe(0);
    expect(countWordSyllables('...')).toBe(0);
  });

  it('sums syllables across a text', () => {
    expect(countSyllables('Alice in Wonderland')).toBe(6);
    expect(countSyllables('')).toBe(0);
    expect(countSyllables('  ')).toBe(0);
    expect(countSyllables('Hello world')).toBe(3);
  });

  it('counts syllables per line', () => {
    expect(syllablesPerLine('Hello world\nAlice')).toEqual([3, 2]);
    expect(syllablesPerLine('')).toEqual([0]);
    expect(syllablesPerLine('one\n\ntwo')).toEqual([1, 0, 1]);
  });
});
