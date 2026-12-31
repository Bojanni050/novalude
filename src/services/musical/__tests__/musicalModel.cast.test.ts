import { describe, expect, it } from 'vitest';
import { CharacterProfile, EpubChapter, MusicalNumberType } from '../../../types/project';
import {
  addCastMember,
  addLyricSection,
  addMusicalNumber,
  createDefaultMusicalData,
  normalizeMusicalData,
  reconcileMusicalData,
  removeCastMember,
  setSectionCast,
  updateCastMember,
  updateMusicalNumber,
} from '../musicalModel';

function chapter(id: string, order: number): EpubChapter {
  return {
    id,
    href: `Text/${id}.xhtml`,
    fullPath: `OEBPS/Text/${id}.xhtml`,
    title: `Chapter ${id}`,
    content: '<p>Scene text</p>',
    originalXhtml: '<html><body><p>Scene text</p></body></html>',
    order,
    wordCount: 2,
  };
}

function character(id: string, name: string): CharacterProfile {
  return { id, name, role: 'Supporting', traits: [] };
}

function dataWithNumber(type: MusicalNumberType | null = null) {
  const data = createDefaultMusicalData([chapter('a', 0)]);
  return addMusicalNumber(data, 'Opening', 'a', type);
}

describe('musicalModel cast & number types', () => {
  it('adds numbers with a validated type and defaults untyped numbers to null', () => {
    const typed = dataWithNumber('solo');
    expect(typed.numbers[0].type).toBe('solo');
    expect(typed.numbers[0].cast).toEqual([]);

    const untyped = dataWithNumber();
    expect(untyped.numbers[0].type).toBeNull();

    const badType = 'ballad' as unknown as MusicalNumberType;
    const invalid = addMusicalNumber(createDefaultMusicalData([chapter('a', 0)]), 'X', 'a', badType);
    expect(invalid.numbers[0].type).toBeNull();
  });

  it('updates the number type with validation', () => {
    const data = dataWithNumber('solo');
    const numberId = data.numbers[0].id;

    const updated = updateMusicalNumber(data, numberId, { type: 'finale' });
    expect(updated.numbers[0].type).toBe('finale');

    const badType = 'ballad' as unknown as MusicalNumberType;
    const invalid = updateMusicalNumber(data, numberId, { type: badType });
    expect(invalid.numbers[0].type).toBeNull();
  });

  it('adds, updates, and removes cast members with dedupe', () => {
    let data = dataWithNumber('duet');
    const numberId = data.numbers[0].id;
    data = addCastMember(data, numberId, 'char-1', 'Sopraan', 'Lead');
    data = addCastMember(data, numberId, 'char-2', null, 'Harmony');

    expect(data.numbers[0].cast).toHaveLength(2);
    expect(data.numbers[0].cast[0]).toEqual({ characterId: 'char-1', vocalRange: 'Sopraan', notes: 'Lead' });
    expect(addCastMember(data, numberId, 'char-1')).toBe(data);
    expect(addCastMember(data, numberId, '   ')).toBe(data);
    expect(addCastMember(data, 'missing-number', 'char-3')).toBe(data);

    const updated = updateCastMember(data, numberId, 'char-1', { vocalRange: 'Mezzo', notes: 'Changed' });
    expect(updated.numbers[0].cast[0]).toMatchObject({ vocalRange: 'Mezzo', notes: 'Changed' });
    expect(updateCastMember(data, numberId, 'char-unknown', { notes: 'x' })).toBe(data);

    const removed = removeCastMember(updated, numberId, 'char-1');
    expect(removed.numbers[0].cast.map(member => member.characterId)).toEqual(['char-2']);
    expect(removeCastMember(removed, numberId, 'char-1')).toBe(removed);
  });

  it('prunes cast links to deleted characters during reconcile when characters are provided', () => {
    let data = dataWithNumber('ensemble');
    const numberId = data.numbers[0].id;
    data = addCastMember(data, numberId, 'char-1');
    data = addCastMember(data, numberId, 'char-gone');
    const chapters = [chapter('a', 0)];

    // Zonder characters-lijst blijft cast ongemoeid (backward compatible)
    expect(reconcileMusicalData(data, chapters)).toBe(data);

    const pruned = reconcileMusicalData(data, chapters, [character('char-1', 'Alice')]);
    expect(pruned.numbers[0].cast.map(member => member.characterId)).toEqual(['char-1']);

    const allGone = reconcileMusicalData(data, chapters, []);
    expect(allGone.numbers[0].cast).toEqual([]);
  });

  it('upgrades v2 JSON and sanitizes untrusted cast data', () => {
    const chapters = [chapter('a', 0)];
    const characters = [character('char-1', 'Alice'), character('char-2', 'Bob')];

    const v2 = normalizeMusicalData({
      version: 2,
      enabled: true,
      acts: [{ id: 'act-1', title: 'One', order: 0 }],
      scenes: [{ id: 'a', actId: 'act-1' }],
      numbers: [{ id: 'n1', title: 'Song', sceneId: 'a', order: 0, lyrics: [] }],
      chorusLibrary: [],
    }, chapters, characters);

    expect(v2?.version).toBe(5);
    expect(v2?.numbers[0].type).toBeNull();
    expect(v2?.numbers[0].cast).toEqual([]);

    const dirty = normalizeMusicalData({
      enabled: true,
      numbers: [{
        id: 'n1',
        title: 'Song',
        type: 'ballad',
        cast: [
          { characterId: 'char-1', vocalRange: 'Sopraan', notes: 'Lead' },
          { characterId: 'char-1', vocalRange: 'Dup' },
          { characterId: 'char-gone', notes: 'Stale' },
          { vocalRange: 'No id' },
          { characterId: 'char-2', vocalRange: 42, notes: null },
        ],
      }],
    }, chapters, characters);

    expect(dirty?.numbers[0].type).toBeNull();
    expect(dirty?.numbers[0].cast).toEqual([
      { characterId: 'char-1', vocalRange: 'Sopraan', notes: 'Lead' },
      { characterId: 'char-2', vocalRange: null, notes: null },
    ]);
  });

  it('sets and clears per-section cast with inheritance semantics', () => {
    const chapters = [chapter('a', 0)];
    let data = createDefaultMusicalData(chapters);
    data = addMusicalNumber(data, 'Song', 'a');
    const numberId = data.numbers[0].id;
    data = addLyricSection(data, numberId, 'verse', 'First verse');
    data = addLyricSection(data, numberId, 'chorus', 'Refrain');
    const [verse, chorus] = data.numbers[0].lyrics;

    // Nieuwe secties starten leeg: ze erven de nummer-cast
    expect(verse.cast).toEqual([]);
    expect(chorus.cast).toEqual([]);

    // IDs worden getrimd, gededupliceerd en lege strings genegeerd
    data = setSectionCast(data, numberId, verse.id, ['char-1', ' char-2 ', 'char-1', '']);
    expect(data.numbers[0].lyrics[0].cast).toEqual(['char-1', 'char-2']);
    expect(data.numbers[0].lyrics[1].cast).toEqual([]);

    // Leegmaken = weer erven van de nummer-cast
    data = setSectionCast(data, numberId, verse.id, []);
    expect(data.numbers[0].lyrics[0].cast).toEqual([]);

    // Onbekende nummer of sectie: data ongewijzigd
    expect(setSectionCast(data, 'missing', verse.id, ['char-1'])).toBe(data);
    expect(setSectionCast(data, numberId, 'missing', ['char-1'])).toBe(data);
  });

  it('parses and prunes section cast during normalize and reconcile', () => {
    const chapters = [chapter('a', 0)];
    const characters = [character('char-1', 'Alice')];
    const raw = {
      enabled: true,
      numbers: [{
        id: 'n1',
        title: 'Song',
        lyrics: [
          { id: 's1', type: 'verse', text: 'La', order: 0, cast: ['char-1', 'char-gone', 'char-1', 42] },
          { id: 's2', type: 'chorus', text: 'Ref', order: 1 },
        ],
      }],
    };

    const parsed = normalizeMusicalData(raw, chapters, characters);
    expect(parsed?.version).toBe(5);
    expect(parsed?.numbers[0].lyrics[0].cast).toEqual(['char-1']);
    expect(parsed?.numbers[0].lyrics[1].cast).toEqual([]);

    // Zonder characters-lijst blijven onbekende ids staan
    const withoutCharacters = normalizeMusicalData(raw, chapters);
    expect(withoutCharacters?.numbers[0].lyrics[0].cast).toEqual(['char-1', 'char-gone']);

    // Reconcile met characters-lijst snoeit verouderde sectie-cast weg
    let data = createDefaultMusicalData(chapters);
    data = addMusicalNumber(data, 'Song', 'a');
    const numberId = data.numbers[0].id;
    data = addLyricSection(data, numberId, 'verse', 'La');
    const sectionId = data.numbers[0].lyrics[0].id;
    data = setSectionCast(data, numberId, sectionId, ['char-1', 'char-gone']);
    const pruned = reconcileMusicalData(data, chapters, characters);
    expect(pruned.numbers[0].lyrics[0].cast).toEqual(['char-1']);

    // Zonder characters-lijst is er niets te snoeien
    expect(reconcileMusicalData(data, chapters)).toBe(data);
  });
});
