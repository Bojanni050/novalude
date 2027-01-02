import JSZip from 'jszip';
import { describe, expect, it } from 'vitest';
import { EpubChapter } from '../../../types/project';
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
  setSectionCast,
  updateLyricSection,
} from '../musicalModel';
import {
  buildCueSheetDocx,
  buildCueSheetMarkdown,
  buildLibrettoDocx,
  buildLibrettoMarkdown,
  buildLyricsDocx,
  buildLyricsMarkdown,
  htmlToPlainText,
  MusicalExportLabels,
  MusicalExportSource,
  sanitizeFilename,
} from '../musicalExport';

function chapter(id: string, order: number, title: string, content: string): EpubChapter {
  return {
    id,
    href: `Text/${id}.xhtml`,
    fullPath: `OEBPS/Text/${id}.xhtml`,
    title,
    content,
    originalXhtml: `<html><body>${content}</body></html>`,
    order,
    wordCount: 4,
  };
}

const labels: MusicalExportLabels = {
  libretto: 'Libretto',
  lyrics: 'Lyrics',
  cueSheet: 'Cue sheet',
  cast: 'Cast',
  unassigned: 'Unassigned',
  noCues: 'No cues yet.',
  time: 'Time',
  category: 'Category',
  description: 'Description',
  sectionLabel: type =>
    type === 'verse' ? 'Verse' : type === 'chorus' ? 'Chorus' : 'Bridge',
  categoryLabel: category => category ?? 'None',
  numberTypeLabel: type => type ?? 'Untyped',
};

function makeSource(): MusicalExportSource {
  const chapters = [
    chapter('a', 0, 'Scene One', '<p>Alice falls down the rabbit hole.</p>'),
    chapter('b', 1, 'Scene Two', '<p>The Mad Hatter pours tea.</p><p>More text here.</p>'),
  ];
  let data = createDefaultMusicalData(chapters, 'Act One');
  data = addMusicalAct(data, 'Act Two');
  const [actOne, actTwo] = data.acts.map(act => act.id);
  data = assignMusicalScene(data, 'a', actOne);
  data = assignMusicalScene(data, 'b', actTwo);

  // Number in scene a with verse, library chorus and cast
  data = addMusicalNumber(data, 'Opening Number', 'a', 'opening');
  const openingId = data.numbers[0].id;
  data = addLyricSection(data, openingId, 'verse', 'Verse line one');
  data = addChorusLibraryEntry(data, 'Refrain', 'Sing the refrain');
  const chorusId = data.chorusLibrary[0].id;
  data = addLyricSection(data, openingId, 'chorus');
  const chorusSectionId = data.numbers[0].lyrics[1].id;
  data = linkLyricSectionToChorus(data, openingId, chorusSectionId, chorusId);
  data = addCastMember(data, openingId, 'char-alice', 'Soprano');
  // Per-section cast: Bob sings the verse, overriding the number cast
  data = setSectionCast(data, openingId, data.numbers[0].lyrics[0].id, ['char-bob']);

  // Unassigned number
  data = addMusicalNumber(data, 'Finale Tune', null, 'finale');
  data = addLyricSection(data, data.numbers[1].id, 'verse', 'Final verse line');

  // Cues in both scenes plus one unassigned
  data = addCue(data, 'a', 'lighting', 'Lights up', '0:05');
  data = addCue(data, 'b', 'sound', 'Thunder', null);
  data = addCue(data, null, 'transition', 'Scene change');

  return {
    title: 'Test Musical',
    chapters,
    characters: [
      { id: 'char-alice', name: 'Alice' },
      { id: 'char-bob', name: 'Bob' },
    ],
    data,
    labels,
  };
}

async function documentXml(blob: Blob): Promise<string> {
  // Packer.toBlob returns a real Blob in the browser; in the node test
  // environment JSZip hands back a buffer-like object instead.
  const candidate = blob as unknown as { arrayBuffer?: () => Promise<ArrayBuffer> };
  const data =
    typeof candidate.arrayBuffer === 'function' ? await candidate.arrayBuffer() : blob;
  const zip = await JSZip.loadAsync(data as ArrayBuffer);
  const file = zip.file('word/document.xml');
  if (!file) throw new Error('word/document.xml missing in generated docx');
  return file.async('string');
}

describe('musicalExport helpers', () => {
  it('strips HTML to plain text', () => {
    expect(htmlToPlainText('<p>Hello <strong>world</strong></p><p>Line &amp; more</p>')).toBe(
      'Hello world\nLine & more'
    );
    expect(htmlToPlainText('<p>One</p><br/><p>Two</p>')).toBe('One\n\nTwo');
    expect(htmlToPlainText('')).toBe('');
  });

  it('sanitizes file names', () => {
    expect(sanitizeFilename('My: Book/Name?')).toBe('My- Book-Name-');
    expect(sanitizeFilename('   ')).toBe('novalude');
    expect(sanitizeFilename('Alice & Wonderland')).toBe('Alice & Wonderland');
  });
});

describe('musicalExport docx builders', () => {
  it('builds a libretto with acts, scenes, prose, numbers and resolved lyrics', async () => {
    const xml = await documentXml(await buildLibrettoDocx(makeSource()));

    expect(xml).toContain('Test Musical');
    expect(xml).toContain('Libretto');
    expect(xml).toContain('Act One');
    expect(xml).toContain('Act Two');
    expect(xml).toContain('Scene One');
    expect(xml).toContain('Scene Two');
    // Scene prose is included in the libretto
    expect(xml).toContain('Alice falls down the rabbit hole.');
    expect(xml).toContain('The Mad Hatter pours tea.');
    // Number with type, cast and lyrics
    expect(xml).toContain('Opening Number');
    expect(xml).toContain('opening');
    expect(xml).toContain('Cast: Alice');
    expect(xml).toContain('Cast: Bob');
    expect(xml).toContain('Verse line one');
    // Chorus reference resolves to the library text
    expect(xml).toContain('Sing the refrain');
    // Unassigned number ends up in the unassigned group
    expect(xml).toContain('Unassigned');
    expect(xml).toContain('Finale Tune');
  });

  it('applies lyric override text instead of the library text', async () => {
    const source = makeSource();
    const opening = source.data.numbers[0];
    const chorusSection = opening.lyrics.find(section => section.type === 'chorus');
    expect(chorusSection).toBeDefined();
    source.data = setLyricSectionOverride(
      source.data,
      opening.id,
      chorusSection!.id,
      'Overridden refrain'
    );

    const xml = await documentXml(await buildLyricsDocx(source));
    expect(xml).toContain('Overridden refrain');
    expect(xml).not.toContain('Sing the refrain');
  });

  it('builds a lyrics sheet without scene prose', async () => {
    const xml = await documentXml(await buildLyricsDocx(makeSource()));

    expect(xml).toContain('Test Musical');
    expect(xml).toContain('Lyrics');
    expect(xml).toContain('Opening Number');
    // Meta line carries the scene title
    expect(xml).toContain('Scene One');
    expect(xml).toContain('Cast: Bob');
    expect(xml).toContain('Verse line one');
    expect(xml).toContain('Sing the refrain');
    expect(xml).toContain('Finale Tune');
    expect(xml).toContain('Final verse line');
    // Prose stays out of the lyrics sheet
    expect(xml).not.toContain('Alice falls down the rabbit hole.');
  });

  it('builds a cue sheet with per-scene tables and an unassigned group', async () => {
    const xml = await documentXml(await buildCueSheetDocx(makeSource()));

    expect(xml).toContain('Test Musical');
    expect(xml).toContain('Cue sheet');
    expect(xml).toContain('Time');
    expect(xml).toContain('Category');
    expect(xml).toContain('Description');
    expect(xml).toContain('Scene One');
    expect(xml).toContain('Scene Two');
    expect(xml).toContain('Lights up');
    expect(xml).toContain('0:05');
    expect(xml).toContain('lighting');
    expect(xml).toContain('Thunder');
    expect(xml).toContain('Scene change');
    expect(xml).toContain('Unassigned');
  });

  it('builds an empty cue sheet with a no-cues note', async () => {
    const source = makeSource();
    source.data = { ...source.data, cues: [] };

    const xml = await documentXml(await buildCueSheetDocx(source));
    expect(xml).toContain('No cues yet.');
    expect(xml).not.toContain('Lights up');
  });
});

describe('musicalExport markdown builders', () => {
  it('builds a libretto markdown with acts, scenes, prose and numbers', () => {
    const md = buildLibrettoMarkdown(makeSource());

    expect(md).toContain('# Test Musical');
    expect(md).toContain('*Libretto*');
    expect(md).toContain('## Act One');
    expect(md).toContain('## Act Two');
    expect(md).toContain('### Scene One');
    expect(md).toContain('Alice falls down the rabbit hole.');
    expect(md).toContain('#### Opening Number');
    expect(md).toContain('Cast: Alice');
    expect(md).toContain('**Verse**');
    expect(md).toContain('*Cast: Bob*');
    expect(md).toContain('Verse line one');
    expect(md).toContain('Sing the refrain');
    expect(md).toContain('## Unassigned');
    expect(md).toContain('Finale Tune');
  });

  it('builds a lyrics markdown without scene prose', () => {
    const md = buildLyricsMarkdown(makeSource());

    expect(md).toContain('# Test Musical');
    expect(md).toContain('*Lyrics*');
    expect(md).toContain('## Opening Number');
    expect(md).toContain('Scene One');
    expect(md).toContain('Verse line one');
    expect(md).toContain('## Finale Tune');
    expect(md).not.toContain('Alice falls down the rabbit hole.');
  });

  it('keeps lyric line breaks as markdown hard breaks', () => {
    const source = makeSource();
    const numberId = source.data.numbers[0].id;
    const sectionId = source.data.numbers[0].lyrics[0].id;
    source.data = updateLyricSection(source.data, numberId, sectionId, { text: 'Line one\nLine two' });

    const md = buildLyricsMarkdown(source);
    expect(md).toContain('Line one  \nLine two');
  });

  it('builds a cue sheet markdown table and escapes pipes in cells', () => {
    const source = makeSource();
    source.data = addCue(source.data, 'a', 'sound', 'Pipe | test', null);

    const md = buildCueSheetMarkdown(source);

    expect(md).toContain('# Test Musical');
    expect(md).toContain('*Cue sheet*');
    expect(md).toContain('## Scene One');
    expect(md).toContain('| Time | Category | Description |');
    expect(md).toContain('| --- | --- | --- |');
    expect(md).toContain('| 0:05 | lighting | Lights up |');
    expect(md).toContain('| — | sound | Thunder |');
    expect(md).toContain('Pipe \\| test');
    expect(md).toContain('## Unassigned');
    expect(md).toContain('Scene change');
  });

  it('builds an empty cue sheet markdown with a no-cues note', () => {
    const source = makeSource();
    source.data = { ...source.data, cues: [] };

    const md = buildCueSheetMarkdown(source);
    expect(md).toContain('No cues yet.');
    expect(md).not.toContain('| Time |');
  });
});
