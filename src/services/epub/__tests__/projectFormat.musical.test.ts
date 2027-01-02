import JSZip from 'jszip';
import { describe, expect, it } from 'vitest';
import { EpubBook, EpubChapter, WriterProjectData } from '../../../types/project';
import {
  addCastMember,
  addChorusLibraryEntry,
  addCue,
  addLyricSection,
  addMusicalAct,
  addMusicalNumber,
  assignMusicalScene,
  createDefaultMusicalData,
  linkLyricSectionToChorus,
  setLyricSectionOverride,
} from '../../musical/musicalModel';
import { parseChronicleProject, saveChronicleProject } from '../projectFormat';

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

function bookWith(writerData?: WriterProjectData): EpubBook {
  const chapters = [chapter('a', 0), chapter('b', 1)];
  return {
    version: '3.0',
    opfPath: 'OEBPS/content.opf',
    opfDir: 'OEBPS/',
    metadata: {
      title: 'Musical Test',
      creator: 'Test Author',
      language: 'en',
      identifier: 'test-identifier',
      publisher: '',
      pubdate: '2026-01-01',
      rights: '',
      description: '',
      subjects: [],
    },
    manifest: Object.fromEntries(chapters.map(item => [item.id, {
      id: item.id,
      href: item.href,
      fullPath: item.fullPath,
      mediaType: 'application/xhtml+xml',
    }])),
    spine: chapters.map(item => ({ idref: item.id })),
    chapters,
    folders: [],
    toc: chapters.map(item => ({
      id: item.id,
      title: item.title,
      href: item.href,
      chapterId: item.id,
      level: 1,
    })),
    assets: [],
    rawFiles: new Map(),
    originalFileName: 'musical-test.epub',
    writerData,
  };
}

function blobToArrayBuffer(blob: Blob): Promise<ArrayBuffer> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as ArrayBuffer);
    reader.onerror = () => reject(reader.error);
    reader.readAsArrayBuffer(blob);
  });
}

async function roundTrip(book: EpubBook): Promise<{ blob: Blob; parsed: EpubBook }> {
  const blob = await saveChronicleProject(book);
  const buffer = await blobToArrayBuffer(blob);
  const parsed = await parseChronicleProject(new Uint8Array(buffer), 'musical-test.chronicle');
  return { blob, parsed };
}

describe('Chronicle musical persistence', () => {
  it('round-trips acts, chapter scenes, and numbers through writer/musical.json', async () => {
    const book = bookWith();
    const initial = createDefaultMusicalData(book.chapters, 'Act I');
    const withSecondAct = addMusicalAct(initial, 'Act II');
    const secondActId = withSecondAct.acts[1].id;
    const reassigned = assignMusicalScene(withSecondAct, 'b', secondActId);
    book.writerData = { musical: addMusicalNumber(reassigned, 'Opening', 'a') };

    const { blob, parsed } = await roundTrip(book);
    const zip = await JSZip.loadAsync(await blobToArrayBuffer(blob));

    expect(zip.file('writer/musical.json')).not.toBeNull();
    expect(parsed.writerData?.musical).toEqual(book.writerData.musical);
    expect(parsed.chapters.map(item => item.id)).toEqual(['a', 'b']);
  });

  it('keeps old projects without musical data unchanged and writes no musical file', async () => {
    const book = bookWith({
      characters: [{
        id: 'char-1',
        name: 'Existing Character',
        role: 'Protagonist',
        traits: [],
      }],
    });

    const { blob, parsed } = await roundTrip(book);
    const zip = await JSZip.loadAsync(await blobToArrayBuffer(blob));

    expect(zip.file('writer/musical.json')).toBeNull();
    expect(parsed.writerData?.musical).toBeUndefined();
    expect(parsed.writerData?.characters?.[0].name).toBe('Existing Character');
  });

  it('loads a project where musical.json is the only writer-data file', async () => {
    const book = bookWith();
    book.writerData = { musical: createDefaultMusicalData(book.chapters) };
    const { blob } = await roundTrip(book);
    const zip = await JSZip.loadAsync(await blobToArrayBuffer(blob));

    Object.keys(zip.files)
      .filter(path =>
        path.startsWith('writer/') &&
        path.endsWith('.json') &&
        path !== 'writer/musical.json'
      )
      .forEach(path => zip.remove(path));
    expect(zip.file('writer/musical.json')).not.toBeNull();
    const musicalOnlyBuffer = await zip.generateAsync({ type: 'uint8array' });
    const parsed = await parseChronicleProject(musicalOnlyBuffer, 'musical-only.chronicle');

    expect(parsed.writerData?.musical).toEqual(book.writerData.musical);
  });

  it('reconciles stale scene references during the save and parse round-trip', async () => {
    const book = bookWith();
    const initial = createDefaultMusicalData(book.chapters);
    book.writerData = {
      musical: {
        ...addMusicalNumber(initial, 'Orphaned Song', 'a'),
        scenes: [...initial.scenes, { id: 'deleted', actId: initial.acts[0].id }],
        numbers: [{
          id: 'number-orphan',
          title: 'Orphaned Song',
          sceneId: 'deleted',
          order: 0,
          type: null,
          lyrics: [],
          cast: [],
        }],
      },
    };

    const { parsed } = await roundTrip(book);
    expect(parsed.writerData?.musical?.scenes.some(scene => scene.id === 'deleted')).toBe(false);
    expect(parsed.writerData?.musical?.numbers[0].sceneId).toBeNull();
    expect(parsed.writerData?.musical?.numbers[0].title).toBe('Orphaned Song');
  });

  it('round-trips lyric sections, the chorus library, and overrides through writer/musical.json', async () => {
    const book = bookWith();
    let musical = createDefaultMusicalData(book.chapters, 'Act I');
    musical = addMusicalNumber(musical, 'Opening', 'a');
    const numberId = musical.numbers[0].id;
    musical = addChorusLibraryEntry(musical, 'Refrein', 'Library chorus');
    const chorusId = musical.chorusLibrary[0].id;
    musical = addLyricSection(musical, numberId, 'verse', 'Verse line');
    musical = addLyricSection(musical, numberId, 'chorus');
    const chorusSectionId = musical.numbers[0].lyrics[1].id;
    musical = linkLyricSectionToChorus(musical, numberId, chorusSectionId, chorusId);
    musical = setLyricSectionOverride(musical, numberId, chorusSectionId, 'Local override');
    book.writerData = { musical };

    const { blob, parsed } = await roundTrip(book);
    const zip = await JSZip.loadAsync(await blobToArrayBuffer(blob));
    const musicalFile = zip.file('writer/musical.json');
    expect(musicalFile).not.toBeNull();
    const raw = JSON.parse(await musicalFile!.async('string'));

    expect(raw.version).toBe(6);
    expect(raw.chorusLibrary).toHaveLength(1);
    expect(parsed.writerData?.musical).toEqual(book.writerData.musical);
    expect(parsed.writerData?.musical?.numbers[0].lyrics[1]).toMatchObject({
      type: 'chorus',
      chorusRefId: chorusId,
      overrideText: 'Local override',
    });
  });

  it('upgrades a v1 writer/musical.json to version 2 with empty lyrics and chorus library', async () => {
    const book = bookWith();
    const musical = createDefaultMusicalData(book.chapters);
    book.writerData = { musical: addMusicalNumber(musical, 'Opening', 'a') };
    const { blob } = await roundTrip(book);
    const zip = await JSZip.loadAsync(await blobToArrayBuffer(blob));

    // Simuleer een oud v1-bestand: version 1, geen lyrics, geen chorusLibrary
    const saved = book.writerData.musical!;
    const v1Musical = {
      version: 1,
      enabled: saved.enabled,
      acts: saved.acts,
      scenes: saved.scenes,
      numbers: saved.numbers.map(number => ({
        id: number.id,
        title: number.title,
        sceneId: number.sceneId,
        order: number.order,
      })),
    };
    zip.file('writer/musical.json', JSON.stringify(v1Musical, null, 2));
    const v1Buffer = await zip.generateAsync({ type: 'uint8array' });
    const parsed = await parseChronicleProject(v1Buffer, 'v1-project.chronicle');

    expect(parsed.writerData?.musical?.version).toBe(6);
    expect(parsed.writerData?.musical?.chorusLibrary).toEqual([]);
    expect(parsed.writerData?.musical?.numbers[0].lyrics).toEqual([]);
    expect(parsed.writerData?.musical?.numbers[0].title).toBe('Opening');
  });

  it('round-trips number types and cast links with characters through writer/musical.json', async () => {
    const book = bookWith({
      characters: [{ id: 'char-1', name: 'Alice', role: 'Protagonist', traits: [] }],
    });
    let musical = createDefaultMusicalData(book.chapters, 'Act I');
    musical = addMusicalNumber(musical, 'Opening', 'a', 'opening');
    const numberId = musical.numbers[0].id;
    musical = addCastMember(musical, numberId, 'char-1', 'Sopraan A3-C6', 'Lead vocal');
    book.writerData = { ...book.writerData, musical };

    const { blob, parsed } = await roundTrip(book);
    const zip = await JSZip.loadAsync(await blobToArrayBuffer(blob));
    const raw = JSON.parse(await zip.file('writer/musical.json')!.async('string'));

    expect(raw.version).toBe(6);
    expect(raw.numbers[0].type).toBe('opening');
    expect(raw.numbers[0].cast).toEqual([
      { characterId: 'char-1', vocalRange: 'Sopraan A3-C6', notes: 'Lead vocal' },
    ]);
    expect(parsed.writerData?.musical).toEqual(book.writerData.musical);
  });

  it('prunes cast links to deleted characters on load', async () => {
    const book = bookWith({
      characters: [{ id: 'char-1', name: 'Alice', role: 'Protagonist', traits: [] }],
    });
    let musical = createDefaultMusicalData(book.chapters);
    musical = addMusicalNumber(musical, 'Duet', 'a', 'duet');
    const numberId = musical.numbers[0].id;
    musical = addCastMember(musical, numberId, 'char-1');
    book.writerData = { ...book.writerData, musical };

    const { blob } = await roundTrip(book);
    const zip = await JSZip.loadAsync(await blobToArrayBuffer(blob));
    // Voeg een verweesde cast-link toe aan het opgeslagen bestand (characters.json kent alleen char-1)
    const raw = JSON.parse(await zip.file('writer/musical.json')!.async('string'));
    raw.numbers[0].cast.push({ characterId: 'char-gone', vocalRange: 'Alt', notes: 'Left the show' });
    zip.file('writer/musical.json', JSON.stringify(raw, null, 2));
    const buffer = await zip.generateAsync({ type: 'uint8array' });
    const parsed = await parseChronicleProject(buffer, 'stale-cast.chronicle');

    expect(parsed.writerData?.musical?.numbers[0].cast.map(member => member.characterId)).toEqual(['char-1']);
  });

  it('round-trips cues through writer/musical.json', async () => {
    const book = bookWith();
    let musical = createDefaultMusicalData(book.chapters, 'Act I');
    musical = addCue(musical, 'a', 'music', 'Overture', '0:00');
    musical = addCue(musical, 'b', 'transition', 'Scene change', null);
    book.writerData = { musical };

    const { blob, parsed } = await roundTrip(book);
    const zip = await JSZip.loadAsync(await blobToArrayBuffer(blob));
    const raw = JSON.parse(await zip.file('writer/musical.json')!.async('string'));

    expect(raw.version).toBe(6);
    expect(raw.cues).toHaveLength(2);
    expect(parsed.writerData?.musical).toEqual(book.writerData.musical);
    expect(parsed.writerData?.musical?.cues[0]).toMatchObject({
      sceneId: 'a',
      category: 'music',
      description: 'Overture',
      time: '0:00',
    });
  });
});
