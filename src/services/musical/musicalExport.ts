import {
  Document,
  HeadingLevel,
  Packer,
  Paragraph,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType,
} from 'docx';
import {
  EpubChapter,
  LyricSectionType,
  MusicalCue,
  MusicalCueCategory,
  MusicalNumber,
  MusicalNumberType,
  MusicalProjectData,
} from '../../types/project';
import { resolveLyricSectionText } from './musicalModel';

/**
 * Labels for the generated documents. The caller passes translated strings
 * (and label functions) so the DOCX follows the UI language.
 */
export interface MusicalExportLabels {
  libretto: string;
  lyrics: string;
  cueSheet: string;
  cast: string;
  unassigned: string;
  noCues: string;
  time: string;
  category: string;
  description: string;
  sectionLabel: (type: LyricSectionType) => string;
  categoryLabel: (category: MusicalCueCategory | null) => string;
  numberTypeLabel: (type: MusicalNumberType | null) => string;
}

export interface MusicalExportSource {
  title: string;
  chapters: Pick<EpubChapter, 'id' | 'title' | 'content' | 'order'>[];
  characters: { id: string; name: string }[];
  data: MusicalProjectData;
  labels: MusicalExportLabels;
}

type DocxBlock = Paragraph | Table;
type DocxHeading = (typeof HeadingLevel)[keyof typeof HeadingLevel];

/** Strips HTML to plain text without relying on DOM APIs (works in tests too). */
export function htmlToPlainText(html: string): string {
  return html
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|h[1-6]|li|blockquote|tr)>/gi, '\n')
    .replace(/<li[^>]*>/gi, '- ')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/** Makes a book title safe for use in a file name. */
export function sanitizeFilename(title: string): string {
  const cleaned = title
    .replace(/[\\/:*?"<>|]/g, '-')
    .replace(/\s+/g, ' ')
    .trim();
  return cleaned || 'novalude';
}

function textParagraphs(text: string): Paragraph[] {
  return text
    .split('\n')
    .map(line => new Paragraph({ children: [new TextRun({ text: line })] }));
}

function titleBlock(title: string, subtitle: string): Paragraph[] {
  return [
    new Paragraph({ text: title, heading: HeadingLevel.TITLE }),
    new Paragraph({ children: [new TextRun({ text: subtitle, italics: true })] }),
  ];
}

function sortedNumbers(data: MusicalProjectData): MusicalNumber[] {
  return [...(data.numbers || [])].sort((a, b) => a.order - b.order);
}

function numbersByScene(data: MusicalProjectData): Map<string | null, MusicalNumber[]> {
  const map = new Map<string | null, MusicalNumber[]>();
  sortedNumbers(data).forEach(number => {
    const list = map.get(number.sceneId) || [];
    list.push(number);
    map.set(number.sceneId, list);
  });
  return map;
}

function cuesByScene(data: MusicalProjectData): Map<string | null, MusicalCue[]> {
  const map = new Map<string | null, MusicalCue[]>();
  (data.cues || []).forEach(cue => {
    const list = map.get(cue.sceneId) || [];
    list.push(cue);
    map.set(cue.sceneId, list);
  });
  map.forEach(list => list.sort((a, b) => a.order - b.order));
  return map;
}

/** Renders one number: title, meta line (type + cast) and its lyric sections. */
function renderNumber(
  blocks: DocxBlock[],
  source: MusicalExportSource,
  number: MusicalNumber,
  heading: DocxHeading,
  sceneTitle: string | null
): void {
  const { data, labels, characters } = source;
  blocks.push(new Paragraph({ text: number.title, heading }));

  const meta: string[] = [];
  if (sceneTitle) meta.push(sceneTitle);
  if (number.type) meta.push(labels.numberTypeLabel(number.type));
  const characterById = new Map(characters.map(character => [character.id, character.name]));
  const castNames = number.cast
    .map(member => characterById.get(member.characterId))
    .filter((name): name is string => Boolean(name));
  if (castNames.length > 0) meta.push(`${labels.cast}: ${castNames.join(', ')}`);
  if (meta.length > 0) {
    blocks.push(
      new Paragraph({ children: [new TextRun({ text: meta.join(' · '), italics: true })] })
    );
  }

  number.lyrics.forEach(section => {
    blocks.push(
      new Paragraph({
        children: [new TextRun({ text: labels.sectionLabel(section.type), bold: true })],
      })
    );
    const sectionCastNames = (section.cast || [])
      .map(id => characterById.get(id))
      .filter((name): name is string => Boolean(name));
    if (sectionCastNames.length > 0) {
      blocks.push(
        new Paragraph({
          children: [
            new TextRun({ text: `${labels.cast}: ${sectionCastNames.join(', ')}`, italics: true }),
          ],
        })
      );
    }
    blocks.push(...textParagraphs(resolveLyricSectionText(data, section)));
  });
}

/**
 * Libretto: the full show book — acts, scenes with their prose text and the
 * numbers (with resolved lyrics) per scene. Unassigned scenes and numbers
 * are collected in a final group.
 */
export async function buildLibrettoDocx(source: MusicalExportSource): Promise<Blob> {
  const { title, chapters, data, labels } = source;
  const blocks: DocxBlock[] = titleBlock(title, labels.libretto);
  const sortedChapters = [...chapters].sort((a, b) => a.order - b.order);
  const sceneById = new Map((data.scenes || []).map(scene => [scene.id, scene]));
  const chapterById = new Map(sortedChapters.map(chapter => [chapter.id, chapter]));
  const byScene = numbersByScene(data);
  const acts = [...(data.acts || [])].sort((a, b) => a.order - b.order);

  const renderScene = (chapterId: string) => {
    const chapter = chapterById.get(chapterId);
    if (!chapter) return;
    blocks.push(new Paragraph({ text: chapter.title, heading: HeadingLevel.HEADING_2 }));
    const prose = htmlToPlainText(chapter.content);
    if (prose) blocks.push(...textParagraphs(prose));
    (byScene.get(chapterId) || []).forEach(number =>
      renderNumber(blocks, source, number, HeadingLevel.HEADING_3, null)
    );
  };

  acts.forEach(act => {
    blocks.push(new Paragraph({ text: act.title, heading: HeadingLevel.HEADING_1 }));
    sortedChapters
      .filter(chapter => sceneById.get(chapter.id)?.actId === act.id)
      .forEach(chapter => renderScene(chapter.id));
  });

  const looseChapters = sortedChapters.filter(
    chapter => !sceneById.get(chapter.id)?.actId
  );
  const looseNumbers = byScene.get(null) || [];
  if (looseChapters.length > 0 || looseNumbers.length > 0) {
    blocks.push(new Paragraph({ text: labels.unassigned, heading: HeadingLevel.HEADING_1 }));
    looseChapters.forEach(chapter => renderScene(chapter.id));
    looseNumbers.forEach(number =>
      renderNumber(blocks, source, number, HeadingLevel.HEADING_2, null)
    );
  }

  return Packer.toBlob(
    new Document({ sections: [{ children: blocks }] })
  );
}

/**
 * Lyrics sheet: every number in show order with scene, type, cast and the
 * resolved lyric sections (chorus references and overrides applied).
 */
export async function buildLyricsDocx(source: MusicalExportSource): Promise<Blob> {
  const { title, chapters, data, labels } = source;
  const blocks: DocxBlock[] = titleBlock(title, labels.lyrics);
  const chapterById = new Map(chapters.map(chapter => [chapter.id, chapter.title]));

  sortedNumbers(data).forEach(number => {
    const sceneTitle = number.sceneId ? chapterById.get(number.sceneId) || null : null;
    renderNumber(blocks, source, number, HeadingLevel.HEADING_1, sceneTitle);
  });

  return Packer.toBlob(
    new Document({ sections: [{ children: blocks }] })
  );
}

function cueCell(text: string, width: number, bold = false): TableCell {
  return new TableCell({
    width: { size: width, type: WidthType.PERCENTAGE },
    children: [new Paragraph({ children: [new TextRun({ text, bold })] })],
  });
}

function cueTable(cues: MusicalCue[], labels: MusicalExportLabels): Table {
  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows: [
      new TableRow({
        tableHeader: true,
        children: [
          cueCell(labels.time, 15, true),
          cueCell(labels.category, 22, true),
          cueCell(labels.description, 63, true),
        ],
      }),
      ...cues.map(
        cue =>
          new TableRow({
            children: [
              cueCell(cue.time || '—', 15),
              cueCell(labels.categoryLabel(cue.category), 22),
              cueCell(cue.description, 63),
            ],
          })
      ),
    ],
  });
}

/**
 * Cue sheet: per scene (in chapter order) a table with time, category and
 * description of each cue. Unassigned cues are collected in a final group.
 */
export async function buildCueSheetDocx(source: MusicalExportSource): Promise<Blob> {
  const { title, chapters, data, labels } = source;
  const blocks: DocxBlock[] = titleBlock(title, labels.cueSheet);
  const sortedChapters = [...chapters].sort((a, b) => a.order - b.order);
  const byScene = cuesByScene(data);
  const totalCues = (data.cues || []).length;

  if (totalCues === 0) {
    blocks.push(new Paragraph({ text: labels.noCues }));
  } else {
    sortedChapters.forEach(chapter => {
      const sceneCues = byScene.get(chapter.id) || [];
      if (sceneCues.length === 0) return;
      blocks.push(new Paragraph({ text: chapter.title, heading: HeadingLevel.HEADING_2 }));
      blocks.push(cueTable(sceneCues, labels));
    });

    const looseCues = byScene.get(null) || [];
    if (looseCues.length > 0) {
      blocks.push(new Paragraph({ text: labels.unassigned, heading: HeadingLevel.HEADING_2 }));
      blocks.push(cueTable(looseCues, labels));
    }
  }

  return Packer.toBlob(
    new Document({ sections: [{ children: blocks }] })
  );
}

/* ---- Markdown builders (same content as the DOCX exports) ---- */

/** Lyrics keep their line breaks via Markdown hard breaks (two trailing spaces). */
function mdTextLines(text: string): string {
  return text
    .split('\n')
    .map(line => line.trimEnd())
    .join('  \n');
}

/** Escapes a table cell: pipes would break the table, newlines would break the row. */
function mdCell(text: string): string {
  return text.replace(/\|/g, '\\|').replace(/\r?\n/g, ' ').trim();
}

function renderNumberMarkdown(
  lines: string[],
  source: MusicalExportSource,
  number: MusicalNumber,
  headingLevel: number,
  sceneTitle: string | null
): void {
  const { data, labels, characters } = source;
  lines.push(`${'#'.repeat(headingLevel)} ${number.title}`, '');

  const meta: string[] = [];
  if (sceneTitle) meta.push(sceneTitle);
  if (number.type) meta.push(labels.numberTypeLabel(number.type));
  const characterById = new Map(characters.map(character => [character.id, character.name]));
  const castNames = number.cast
    .map(member => characterById.get(member.characterId))
    .filter((name): name is string => Boolean(name));
  if (castNames.length > 0) meta.push(`${labels.cast}: ${castNames.join(', ')}`);
  if (meta.length > 0) lines.push(`*${meta.join(' · ')}*`, '');

  number.lyrics.forEach(section => {
    lines.push(`**${labels.sectionLabel(section.type)}**`, '');
    const sectionCastNames = (section.cast || [])
      .map(id => characterById.get(id))
      .filter((name): name is string => Boolean(name));
    if (sectionCastNames.length > 0) {
      lines.push(`*${labels.cast}: ${sectionCastNames.join(', ')}*`, '');
    }
    const text = resolveLyricSectionText(data, section).trim();
    if (text) lines.push(mdTextLines(text), '');
  });
}

function finishMarkdown(lines: string[]): string {
  return lines.join('\n').replace(/\n{3,}/g, '\n\n').trim() + '\n';
}

/** Libretto as Markdown: acts, scenes with prose, numbers with resolved lyrics. */
export function buildLibrettoMarkdown(source: MusicalExportSource): string {
  const { title, chapters, data, labels } = source;
  const lines: string[] = [`# ${title}`, '', `*${labels.libretto}*`, ''];
  const sortedChapters = [...chapters].sort((a, b) => a.order - b.order);
  const sceneById = new Map((data.scenes || []).map(scene => [scene.id, scene]));
  const chapterById = new Map(sortedChapters.map(chapter => [chapter.id, chapter]));
  const byScene = numbersByScene(data);
  const acts = [...(data.acts || [])].sort((a, b) => a.order - b.order);

  const renderScene = (chapterId: string) => {
    const chapter = chapterById.get(chapterId);
    if (!chapter) return;
    lines.push(`### ${chapter.title}`, '');
    const prose = htmlToPlainText(chapter.content);
    if (prose) lines.push(prose, '');
    (byScene.get(chapterId) || []).forEach(number =>
      renderNumberMarkdown(lines, source, number, 4, null)
    );
  };

  acts.forEach(act => {
    lines.push(`## ${act.title}`, '');
    sortedChapters
      .filter(chapter => sceneById.get(chapter.id)?.actId === act.id)
      .forEach(chapter => renderScene(chapter.id));
  });

  const looseChapters = sortedChapters.filter(chapter => !sceneById.get(chapter.id)?.actId);
  const looseNumbers = byScene.get(null) || [];
  if (looseChapters.length > 0 || looseNumbers.length > 0) {
    lines.push(`## ${labels.unassigned}`, '');
    looseChapters.forEach(chapter => renderScene(chapter.id));
    looseNumbers.forEach(number => renderNumberMarkdown(lines, source, number, 3, null));
  }

  return finishMarkdown(lines);
}

/** Lyrics sheet as Markdown: every number in show order with meta and sections. */
export function buildLyricsMarkdown(source: MusicalExportSource): string {
  const { title, chapters, data, labels } = source;
  const lines: string[] = [`# ${title}`, '', `*${labels.lyrics}*`, ''];
  const chapterById = new Map(chapters.map(chapter => [chapter.id, chapter.title]));

  sortedNumbers(data).forEach(number => {
    const sceneTitle = number.sceneId ? chapterById.get(number.sceneId) || null : null;
    renderNumberMarkdown(lines, source, number, 2, sceneTitle);
  });

  return finishMarkdown(lines);
}

/** Cue sheet as Markdown: per scene a table with time, category and description. */
export function buildCueSheetMarkdown(source: MusicalExportSource): string {
  const { title, chapters, data, labels } = source;
  const lines: string[] = [`# ${title}`, '', `*${labels.cueSheet}*`, ''];
  const sortedChapters = [...chapters].sort((a, b) => a.order - b.order);
  const byScene = cuesByScene(data);

  if ((data.cues || []).length === 0) {
    lines.push(labels.noCues, '');
    return finishMarkdown(lines);
  }

  const renderTable = (cues: MusicalCue[]) => {
    lines.push(`| ${labels.time} | ${labels.category} | ${labels.description} |`);
    lines.push('| --- | --- | --- |');
    cues.forEach(cue => {
      lines.push(
        `| ${mdCell(cue.time || '—')} | ${mdCell(labels.categoryLabel(cue.category))} | ${mdCell(cue.description)} |`
      );
    });
    lines.push('');
  };

  sortedChapters.forEach(chapter => {
    const sceneCues = byScene.get(chapter.id) || [];
    if (sceneCues.length === 0) return;
    lines.push(`## ${chapter.title}`, '');
    renderTable(sceneCues);
  });

  const looseCues = byScene.get(null) || [];
  if (looseCues.length > 0) {
    lines.push(`## ${labels.unassigned}`, '');
    renderTable(looseCues);
  }

  return finishMarkdown(lines);
}
