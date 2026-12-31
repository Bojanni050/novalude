/**
 * Heuristic syllable counter for songwriting (Dutch/English lyrics).
 *
 * This is deliberately a writing aid, not a linguistics tool: it counts
 * vowel groups per word, treats a word-initial "y" as a consonant, and
 * applies an English-style silent-final-e rule. Expect occasional misses
 * on loanwords and unusual spellings.
 */

const VOWELS = new Set(['a', 'e', 'i', 'o', 'u', 'y', 'ä', 'è', 'ê', 'ë', 'ï', 'ö', 'ü', 'ù', 'û']);

function isVowel(char: string, index: number): boolean {
  if (!VOWELS.has(char)) return false;
  // Word-initial y is a consonant ("yes", "yellow")
  if (char === 'y' && index === 0) return false;
  return true;
}

/** Counts the syllables of a single word. Returns 0 for strings without letters. */
export function countWordSyllables(word: string): number {
  const cleaned = word.toLowerCase().replace(/[^a-zà-ÿ]/g, '');
  if (!cleaned) return 0;

  let count = 0;
  let previousWasVowel = false;
  for (let index = 0; index < cleaned.length; index++) {
    const vowel = isVowel(cleaned[index], index);
    if (vowel && !previousWasVowel) count++;
    previousWasVowel = vowel;
  }

  // English-style silent final e: "make" -> 1, "Alice" -> 2, "one" -> 1.
  // Skipped for single-group words ("the", "de"), vowel+e endings ("blue",
  // "tee", "idee") and consonant+le endings where the e is syllabic
  // ("little", "table"). Known limitation: unaccented "cafe" counts as 1.
  if (
    count > 1 &&
    cleaned.endsWith('e') &&
    !/[aeiouyääèêëîöüùû]e$/.test(cleaned) &&
    !/[^aeiouyääèêëîöüùû]le$/.test(cleaned)
  ) {
    count--;
  }

  return count;
}

/** Counts the syllables of a full text (all words summed). */
export function countSyllables(text: string): number {
  return text
    .split(/\s+/)
    .filter(Boolean)
    .reduce((total, word) => total + countWordSyllables(word), 0);
}

/** Splits a text into lines and counts the syllables of each line. */
export function syllablesPerLine(text: string): number[] {
  return text.split('\n').map(line => countSyllables(line.trim()));
}
