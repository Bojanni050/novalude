import { describe, expect, it } from 'vitest';
import { EpubChapter } from '../../../types/project';
import {
  addChorusLibraryEntry,
  addLyricSection,
  addMusicalNumber,
  createDefaultMusicalData,
  deleteChorusLibraryEntry,
  deleteLyricSection,
  linkLyricSectionToChorus,
  MAX_AUDIO_DATA_URL_LENGTH,
  moveLyricSection,
  normalizeMusicalData,
  resolveLyricSectionText,
  setLyricSectionOverride,
  setSectionAudio,
  unlinkLyricSectionFromChorus,
  updateChorusLibraryEntry,
  updateLyricSection,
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

function dataWithNumber() {
  const data = createDefaultMusicalData([chapter('a', 0)]);
  return addMusicalNumber(data, 'Opening', 'a');
}

describe('musicalModel lyrics', () => {
  it('adds lyric sections with incremental order and inline text', () => {
    const data = dataWithNumber();
    const numberId = data.numbers[0].id;
    const withVerse = addLyricSection(data, numberId, 'verse', 'First line');
    const withChorus = addLyricSection(withVerse, numberId, 'chorus', 'Sing it');
    const sections = withChorus.numbers[0].lyrics;

    expect(sections).toHaveLength(2);
    expect(sections[0]).toMatchObject({
      type: 'verse',
      text: 'First line',
      order: 0,
      chorusRefId: null,
      overrideText: null,
    });
    expect(sections[1]).toMatchObject({ type: 'chorus', text: 'Sing it', order: 1 });
    expect(addLyricSection(withChorus, 'missing-number', 'verse')).toBe(withChorus);
  });

  it('resolves inline, inherited, and overridden chorus text', () => {
    let data = dataWithNumber();
    const numberId = data.numbers[0].id;
    data = addChorusLibraryEntry(data, 'Refrein', 'Library chorus text');
    const chorusId = data.chorusLibrary[0].id;
    data = addLyricSection(data, numberId, 'chorus', 'Inline text');
    const sectionId = data.numbers[0].lyrics[0].id;

    expect(resolveLyricSectionText(data, data.numbers[0].lyrics[0])).toBe('Inline text');

    data = linkLyricSectionToChorus(data, numberId, sectionId, chorusId);
    expect(data.numbers[0].lyrics[0].chorusRefId).toBe(chorusId);
    expect(resolveLyricSectionText(data, data.numbers[0].lyrics[0])).toBe('Library chorus text');

    // Een bibliotheekwijziging werkt door zolang de sectie erft
    data = updateChorusLibraryEntry(data, chorusId, { text: 'Updated chorus' });
    expect(resolveLyricSectionText(data, data.numbers[0].lyrics[0])).toBe('Updated chorus');

    // Een override wint van de bibliotheektekst
    data = setLyricSectionOverride(data, numberId, sectionId, 'Local variation');
    expect(resolveLyricSectionText(data, data.numbers[0].lyrics[0])).toBe('Local variation');

    // Override wissen = weer erven
    data = setLyricSectionOverride(data, numberId, sectionId, null);
    expect(resolveLyricSectionText(data, data.numbers[0].lyrics[0])).toBe('Updated chorus');
  });

  it('only links chorus sections to existing library entries', () => {
    let data = dataWithNumber();
    const numberId = data.numbers[0].id;
    data = addLyricSection(data, numberId, 'verse', 'Verse text');
    const verseId = data.numbers[0].lyrics[0].id;
    data = addChorusLibraryEntry(data, 'Refrein', 'Chorus text');
    const chorusId = data.chorusLibrary[0].id;

    expect(linkLyricSectionToChorus(data, numberId, verseId, chorusId)).toBe(data);
    expect(linkLyricSectionToChorus(data, numberId, verseId, 'missing-chorus')).toBe(data);
    expect(setLyricSectionOverride(data, numberId, verseId, 'x')).toBe(data);
  });

  it('unlinks a referenced section to inline text without losing content', () => {
    let data = dataWithNumber();
    const numberId = data.numbers[0].id;
    data = addChorusLibraryEntry(data, 'Refrein', 'Library text');
    const chorusId = data.chorusLibrary[0].id;
    data = addLyricSection(data, numberId, 'chorus');
    const sectionId = data.numbers[0].lyrics[0].id;
    data = linkLyricSectionToChorus(data, numberId, sectionId, chorusId);

    const unlinked = unlinkLyricSectionFromChorus(data, numberId, sectionId);
    expect(unlinked.numbers[0].lyrics[0]).toMatchObject({
      text: 'Library text',
      chorusRefId: null,
      overrideText: null,
    });
    expect(unlinkLyricSectionFromChorus(unlinked, numberId, sectionId)).toBe(unlinked);
  });

  it('converts referencing sections to inline text when a library entry is deleted', () => {
    let data = dataWithNumber();
    const numberId = data.numbers[0].id;
    data = addChorusLibraryEntry(data, 'Refrein', 'Library text');
    const chorusId = data.chorusLibrary[0].id;
    data = addLyricSection(data, numberId, 'chorus');
    data = addLyricSection(data, numberId, 'chorus');
    const [inheritingId, overridingId] = data.numbers[0].lyrics.map(section => section.id);
    data = linkLyricSectionToChorus(data, numberId, inheritingId, chorusId);
    data = linkLyricSectionToChorus(data, numberId, overridingId, chorusId);
    data = setLyricSectionOverride(data, numberId, overridingId, 'Override text');

    const afterDelete = deleteChorusLibraryEntry(data, chorusId);
    expect(afterDelete.chorusLibrary).toHaveLength(0);
    const [inheriting, overriding] = afterDelete.numbers[0].lyrics;
    expect(inheriting).toMatchObject({ text: 'Library text', chorusRefId: null, overrideText: null });
    expect(overriding).toMatchObject({ text: 'Override text', chorusRefId: null, overrideText: null });
    expect(deleteChorusLibraryEntry(afterDelete, chorusId)).toBe(afterDelete);
  });

  it('inlines the effective text when a referenced section changes to a non-chorus type', () => {
    let data = dataWithNumber();
    const numberId = data.numbers[0].id;
    data = addChorusLibraryEntry(data, 'Refrein', 'Library text');
    const chorusId = data.chorusLibrary[0].id;
    data = addLyricSection(data, numberId, 'chorus');
    const sectionId = data.numbers[0].lyrics[0].id;
    data = linkLyricSectionToChorus(data, numberId, sectionId, chorusId);

    const changed = updateLyricSection(data, numberId, sectionId, { type: 'bridge' });
    expect(changed.numbers[0].lyrics[0]).toMatchObject({
      type: 'bridge',
      text: 'Library text',
      chorusRefId: null,
      overrideText: null,
    });
  });

  it('moves sections by swapping order with the neighbour', () => {
    let data = dataWithNumber();
    const numberId = data.numbers[0].id;
    data = addLyricSection(data, numberId, 'verse', 'A');
    data = addLyricSection(data, numberId, 'chorus', 'B');
    data = addLyricSection(data, numberId, 'bridge', 'C');
    const [a, b, c] = data.numbers[0].lyrics.map(section => section.id);

    const moved = moveLyricSection(data, numberId, c, 'up');
    const ordered = [...moved.numbers[0].lyrics]
      .sort((x, y) => x.order - y.order)
      .map(section => section.id);
    expect(ordered).toEqual([a, c, b]);
    expect(moveLyricSection(moved, numberId, a, 'up')).toBe(moved);
    expect(moveLyricSection(moved, numberId, b, 'down')).toBe(moved);
  });

  it('deletes sections and ignores unknown ids', () => {
    let data = dataWithNumber();
    const numberId = data.numbers[0].id;
    data = addLyricSection(data, numberId, 'verse', 'A');
    const sectionId = data.numbers[0].lyrics[0].id;

    const deleted = deleteLyricSection(data, numberId, sectionId);
    expect(deleted.numbers[0].lyrics).toHaveLength(0);
    expect(deleteLyricSection(deleted, numberId, sectionId)).toBe(deleted);
  });

  it('upgrades v1 JSON and sanitizes untrusted lyric data', () => {
    const chapters = [chapter('a', 0)];
    const v1 = normalizeMusicalData({
      version: 1,
      enabled: true,
      acts: [{ id: 'act-1', title: 'One', order: 0 }],
      scenes: [{ id: 'a', actId: 'act-1' }],
      numbers: [{ id: 'n1', title: 'Song', sceneId: 'a', order: 0 }],
    }, chapters);

    expect(v1?.version).toBe(6);
    expect(v1?.chorusLibrary).toEqual([]);
    expect(v1?.numbers[0].lyrics).toEqual([]);

    const dirty = normalizeMusicalData({
      enabled: true,
      chorusLibrary: [
        { id: 'c1', title: 'Refrein', text: 'La la' },
        { id: 'c1', title: 'Dup', text: 'dup' },
      ],
      numbers: [{
        id: 'n1',
        title: 'Song',
        lyrics: [
          { id: 's1', type: 'chorus', chorusRefId: 'c1', overrideText: 'Own' },
          { id: 's2', type: 'verse', chorusRefId: 'c1', overrideText: 'Ignored' },
          { id: 's3', type: 'unknown-type', text: 42 },
          { id: 's4', type: 'chorus', chorusRefId: 'missing' },
          { id: 's1', type: 'verse' },
        ],
      }],
    }, chapters);

    expect(dirty?.chorusLibrary).toHaveLength(1);
    const lyrics = dirty?.numbers[0].lyrics ?? [];
    expect(lyrics).toHaveLength(4);
    expect(lyrics[0]).toMatchObject({ type: 'chorus', chorusRefId: 'c1', overrideText: 'Own', text: '' });
    expect(lyrics[1]).toMatchObject({ type: 'verse', chorusRefId: null, overrideText: null });
    expect(lyrics[2]).toMatchObject({ type: 'verse', text: '', chorusRefId: null });
    expect(lyrics[3]).toMatchObject({ type: 'chorus', chorusRefId: null, overrideText: null });
  });

  it('attaches, replaces and removes section audio with validation', () => {
    const chapters = [chapter('a', 0)];
    let data = createDefaultMusicalData(chapters);
    data = addMusicalNumber(data, 'Song', 'a');
    const numberId = data.numbers[0].id;
    data = addLyricSection(data, numberId, 'verse', 'La la la');
    const sectionId = data.numbers[0].lyrics[0].id;

    // Nieuwe secties hebben geen audio
    expect(data.numbers[0].lyrics[0].audio).toBeNull();

    const clip = { name: '  demo.mp3  ', dataUrl: 'data:audio/mpeg;base64,QUJD' };
    data = setSectionAudio(data, numberId, sectionId, clip);
    expect(data.numbers[0].lyrics[0].audio).toEqual({ name: 'demo.mp3', dataUrl: 'data:audio/mpeg;base64,QUJD' });

    // Vervangen en verwijderen
    data = setSectionAudio(data, numberId, sectionId, { name: 'take2.wav', dataUrl: 'data:audio/wav;base64,REVG' });
    expect(data.numbers[0].lyrics[0].audio?.name).toBe('take2.wav');
    data = setSectionAudio(data, numberId, sectionId, null);
    expect(data.numbers[0].lyrics[0].audio).toBeNull();

    // Ongeldige data-URLs worden geweigerd
    expect(setSectionAudio(data, numberId, sectionId, { name: 'x.mp3', dataUrl: 'https://evil.example/x.mp3' })).toBe(data);
    expect(setSectionAudio(data, numberId, sectionId, { name: 'x.mp3', dataUrl: 'data:audio/mpeg,QUJD' })).toBe(data);
    expect(setSectionAudio(data, numberId, sectionId, { name: '', dataUrl: 'data:audio/mpeg;base64,QUJD' })).toBe(data);

    // Te grote data-URL wordt geweigerd
    const oversized = 'data:audio/mpeg;base64,' + 'A'.repeat(MAX_AUDIO_DATA_URL_LENGTH);
    expect(setSectionAudio(data, numberId, sectionId, { name: 'big.mp3', dataUrl: oversized })).toBe(data);

    // Onbekende nummer of sectie: ongewijzigd
    expect(setSectionAudio(data, 'missing', sectionId, clip)).toBe(data);
    expect(setSectionAudio(data, numberId, 'missing', clip)).toBe(data);
  });

  it('parses section audio during normalize and rejects malformed clips', () => {
    const chapters = [chapter('a', 0)];
    const raw = {
      enabled: true,
      numbers: [{
        id: 'n1',
        title: 'Song',
        lyrics: [
          { id: 's1', type: 'verse', text: 'La', order: 0, audio: { name: 'demo.mp3', dataUrl: 'data:audio/mpeg;base64,QUJD' } },
          { id: 's2', type: 'verse', text: 'Le', order: 1, audio: { name: 'bad.mp3', dataUrl: 'https://example.com/x.mp3' } },
          { id: 's3', type: 'chorus', text: 'Ref', order: 2, audio: { name: 'big.mp3', dataUrl: 'data:audio/mpeg;base64,' + 'A'.repeat(MAX_AUDIO_DATA_URL_LENGTH) } },
          { id: 's4', type: 'bridge', text: 'Br', order: 3, audio: 'not-an-object' },
        ],
      }],
    };

    const parsed = normalizeMusicalData(raw, chapters);
    expect(parsed?.version).toBe(6);
    const lyrics = parsed?.numbers[0].lyrics ?? [];
    expect(lyrics[0].audio).toEqual({ name: 'demo.mp3', dataUrl: 'data:audio/mpeg;base64,QUJD' });
    expect(lyrics[1].audio).toBeNull();
    expect(lyrics[2].audio).toBeNull();
    expect(lyrics[3].audio).toBeNull();

    // Round-trip: geserialiseerde audio overleeft een normalize-cyclus
    const roundTripped = normalizeMusicalData(JSON.parse(JSON.stringify(parsed)), chapters);
    expect(roundTripped?.numbers[0].lyrics[0].audio).toEqual({ name: 'demo.mp3', dataUrl: 'data:audio/mpeg;base64,QUJD' });
  });
});
