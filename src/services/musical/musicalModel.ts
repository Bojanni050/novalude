import {
  ChorusLibraryEntry,
  EpubChapter,
  LyricSection,
  LyricSectionType,
  MusicalAct,
  MusicalNumber,
  MusicalProjectData,
  MusicalScene,
} from '../../types/project';

function createId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

function nextOrder(items: Array<{ order: number }>): number {
  return items.reduce((max, item) => Math.max(max, item.order), -1) + 1;
}

function byChapterOrder(chapters: EpubChapter[]): EpubChapter[] {
  return [...chapters].sort((a, b) => a.order - b.order);
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? value as Record<string, unknown>
    : null;
}

export function createDefaultMusicalData(
  chapters: EpubChapter[],
  actTitle: string = 'Act I'
): MusicalProjectData {
  const actId = createId('act');
  return {
    version: 2,
    enabled: true,
    acts: [{ id: actId, title: actTitle.trim() || 'Act I', order: 0 }],
    scenes: byChapterOrder(chapters).map(chapter => ({ id: chapter.id, actId })),
    numbers: [],
    chorusLibrary: [],
  };
}

/**
 * Reconciles optional musical metadata with the manuscript's current chapters.
 * New chapters become unassigned scenes; deleted scenes detach their numbers.
 * Returns the original object when nothing changed to keep renders and saves stable.
 */
export function reconcileMusicalData(
  data: MusicalProjectData,
  chapters: EpubChapter[]
): MusicalProjectData {
  const orderedChapters = byChapterOrder(chapters);
  const chapterIds = new Set(orderedChapters.map(chapter => chapter.id));
  const actIds = new Set(data.acts.map(act => act.id));
  const previousScenes = new Map(data.scenes.map(scene => [scene.id, scene]));
  let scenesChanged = data.scenes.length !== orderedChapters.length;

  const scenes = orderedChapters.map(chapter => {
    const previous = previousScenes.get(chapter.id);
    const actId = previous?.actId !== null && previous?.actId !== undefined && actIds.has(previous.actId)
      ? previous.actId
      : null;
    if (!previous || previous.actId !== actId) {
      scenesChanged = true;
      return { id: chapter.id, actId };
    }
    return previous;
  });

  if (data.scenes.some((scene, index) => scene !== scenes[index])) {
    scenesChanged = true;
  }

  let numbersChanged = false;
  const numbers = data.numbers.map(number => {
    if (number.sceneId !== null && !chapterIds.has(number.sceneId)) {
      numbersChanged = true;
      return { ...number, sceneId: null };
    }
    return number;
  });

  if (!scenesChanged && !numbersChanged) {
    return data;
  }

  return {
    ...data,
    scenes: scenesChanged ? scenes : data.scenes,
    numbers: numbersChanged ? numbers : data.numbers,
  };
}

export function addMusicalAct(data: MusicalProjectData, title: string): MusicalProjectData {
  const trimmed = title.trim();
  if (!trimmed) return data;
  const act: MusicalAct = {
    id: createId('act'),
    title: trimmed,
    order: nextOrder(data.acts),
  };
  return { ...data, acts: [...data.acts, act] };
}

export function updateMusicalAct(
  data: MusicalProjectData,
  actId: string,
  updates: Partial<Omit<MusicalAct, 'id'>>
): MusicalProjectData {
  return {
    ...data,
    acts: data.acts.map(act => act.id === actId ? { ...act, ...updates } : act),
  };
}

export function deleteMusicalAct(data: MusicalProjectData, actId: string): MusicalProjectData {
  return {
    ...data,
    acts: data.acts.filter(act => act.id !== actId),
    scenes: data.scenes.map(scene => scene.actId === actId ? { ...scene, actId: null } : scene),
  };
}

export function assignMusicalScene(
  data: MusicalProjectData,
  sceneId: string,
  actId: string | null
): MusicalProjectData {
  if (actId !== null && !data.acts.some(act => act.id === actId)) return data;
  if (!data.scenes.some(scene => scene.id === sceneId)) return data;
  return {
    ...data,
    scenes: data.scenes.map(scene => scene.id === sceneId ? { ...scene, actId } : scene),
  };
}

export function addMusicalNumber(
  data: MusicalProjectData,
  title: string,
  sceneId: string | null = null
): MusicalProjectData {
  const trimmed = title.trim();
  if (!trimmed) return data;
  const number: MusicalNumber = {
    id: createId('number'),
    title: trimmed,
    sceneId: sceneId && data.scenes.some(scene => scene.id === sceneId) ? sceneId : null,
    order: nextOrder(data.numbers),
    lyrics: [],
  };
  return { ...data, numbers: [...data.numbers, number] };
}

export function updateMusicalNumber(
  data: MusicalProjectData,
  numberId: string,
  updates: Partial<Omit<MusicalNumber, 'id'>>
): MusicalProjectData {
  const normalizedUpdates = { ...updates };
  if (
    normalizedUpdates.sceneId !== undefined &&
    normalizedUpdates.sceneId !== null &&
    !data.scenes.some(scene => scene.id === normalizedUpdates.sceneId)
  ) {
    normalizedUpdates.sceneId = null;
  }
  return {
    ...data,
    numbers: data.numbers.map(number =>
      number.id === numberId ? { ...number, ...normalizedUpdates } : number
    ),
  };
}

export function deleteMusicalNumber(data: MusicalProjectData, numberId: string): MusicalProjectData {
  return { ...data, numbers: data.numbers.filter(number => number.id !== numberId) };
}

/** Normalizes untrusted JSON from writer/musical.json and reconciles scene references. */
export function normalizeMusicalData(
  raw: unknown,
  chapters: EpubChapter[]
): MusicalProjectData | null {
  const record = asRecord(raw);
  if (!record) return null;
  if (
    !('enabled' in record) &&
    !Array.isArray(record.acts) &&
    !Array.isArray(record.scenes) &&
    !Array.isArray(record.numbers)
  ) {
    return null;
  }

  const acts: MusicalAct[] = [];
  const actIds = new Set<string>();
  const rawActs = Array.isArray(record.acts) ? record.acts : [];
  rawActs.forEach((value, index) => {
    const item = asRecord(value);
    if (!item || typeof item.id !== 'string' || !item.id || actIds.has(item.id)) return;
    actIds.add(item.id);
    acts.push({
      ...item,
      id: item.id,
      title: typeof item.title === 'string' ? item.title : `Act ${index + 1}`,
      order: typeof item.order === 'number' && Number.isFinite(item.order) ? item.order : index,
    });
  });

  const scenes: MusicalScene[] = [];
  const sceneIds = new Set<string>();
  const rawScenes = Array.isArray(record.scenes) ? record.scenes : [];
  rawScenes.forEach(value => {
    const item = asRecord(value);
    if (!item || typeof item.id !== 'string' || !item.id || sceneIds.has(item.id)) return;
    sceneIds.add(item.id);
    scenes.push({
      ...item,
      id: item.id,
      actId: typeof item.actId === 'string' ? item.actId : null,
    });
  });

  const chorusLibrary = parseChorusLibrary(record.chorusLibrary);
  const chorusIds = new Set(chorusLibrary.map(entry => entry.id));

  const numbers: MusicalNumber[] = [];
  const numberIds = new Set<string>();
  const rawNumbers = Array.isArray(record.numbers) ? record.numbers : [];
  rawNumbers.forEach((value, index) => {
    const item = asRecord(value);
    if (!item || typeof item.id !== 'string' || !item.id || numberIds.has(item.id)) return;
    numberIds.add(item.id);
    numbers.push({
      ...item,
      id: item.id,
      title: typeof item.title === 'string' ? item.title : `Number ${index + 1}`,
      sceneId: typeof item.sceneId === 'string' ? item.sceneId : null,
      order: typeof item.order === 'number' && Number.isFinite(item.order) ? item.order : index,
      lyrics: parseLyricSections(item.lyrics, chorusIds),
    });
  });

  const normalized: MusicalProjectData = {
    ...record,
    version: 2,
    enabled: record.enabled !== false,
    acts,
    scenes,
    numbers,
    chorusLibrary,
  };
  return reconcileMusicalData(normalized, chapters);
}

const LYRIC_SECTION_TYPES: LyricSectionType[] = ['verse', 'chorus', 'bridge'];

function isLyricSectionType(value: unknown): value is LyricSectionType {
  return typeof value === 'string' && (LYRIC_SECTION_TYPES as string[]).includes(value);
}

function parseChorusLibrary(raw: unknown): ChorusLibraryEntry[] {
  const entries: ChorusLibraryEntry[] = [];
  const ids = new Set<string>();
  const rawEntries = Array.isArray(raw) ? raw : [];
  rawEntries.forEach((value, index) => {
    const item = asRecord(value);
    if (!item || typeof item.id !== 'string' || !item.id || ids.has(item.id)) return;
    ids.add(item.id);
    entries.push({
      ...item,
      id: item.id,
      title: typeof item.title === 'string' ? item.title : `Chorus ${index + 1}`,
      text: typeof item.text === 'string' ? item.text : '',
    });
  });
  return entries;
}

function parseLyricSections(raw: unknown, chorusIds: Set<string>): LyricSection[] {
  const sections: LyricSection[] = [];
  const ids = new Set<string>();
  const rawSections = Array.isArray(raw) ? raw : [];
  rawSections.forEach((value, index) => {
    const item = asRecord(value);
    if (!item || typeof item.id !== 'string' || !item.id || ids.has(item.id)) return;
    ids.add(item.id);
    const type: LyricSectionType = isLyricSectionType(item.type) ? item.type : 'verse';
    const chorusRefId =
      type === 'chorus' && typeof item.chorusRefId === 'string' && chorusIds.has(item.chorusRefId)
        ? item.chorusRefId
        : null;
    sections.push({
      ...item,
      id: item.id,
      type,
      text: typeof item.text === 'string' ? item.text : '',
      order: typeof item.order === 'number' && Number.isFinite(item.order) ? item.order : index,
      chorusRefId,
      overrideText: chorusRefId && typeof item.overrideText === 'string' ? item.overrideText : null,
    });
  });
  return sections;
}

/**
 * Effective text of a lyric section: per-section override wins, then the referenced
 * library chorus text, then the section's own inline text.
 */
export function resolveLyricSectionText(data: MusicalProjectData, section: LyricSection): string {
  if (section.chorusRefId) {
    const entry = data.chorusLibrary.find(item => item.id === section.chorusRefId);
    if (entry) {
      return section.overrideText !== null ? section.overrideText : entry.text;
    }
  }
  return section.text;
}

/** Maps the lyrics of one number; returning null from the updater keeps the data unchanged. */
function updateNumberLyrics(
  data: MusicalProjectData,
  numberId: string,
  update: (lyrics: LyricSection[]) => LyricSection[] | null
): MusicalProjectData {
  const number = data.numbers.find(item => item.id === numberId);
  if (!number) return data;
  const nextLyrics = update(number.lyrics);
  if (!nextLyrics) return data;
  return {
    ...data,
    numbers: data.numbers.map(item =>
      item.id === numberId ? { ...item, lyrics: nextLyrics } : item
    ),
  };
}

export function addLyricSection(
  data: MusicalProjectData,
  numberId: string,
  type: LyricSectionType,
  text: string = ''
): MusicalProjectData {
  if (!isLyricSectionType(type)) return data;
  return updateNumberLyrics(data, numberId, lyrics => [
    ...lyrics,
    {
      id: createId('lyric'),
      type,
      text,
      order: nextOrder(lyrics),
      chorusRefId: null,
      overrideText: null,
    },
  ]);
}

export function updateLyricSection(
  data: MusicalProjectData,
  numberId: string,
  sectionId: string,
  updates: Partial<Omit<LyricSection, 'id' | 'chorusRefId' | 'overrideText'>>
): MusicalProjectData {
  return updateNumberLyrics(data, numberId, lyrics => {
    const section = lyrics.find(item => item.id === sectionId);
    if (!section) return null;
    const next: LyricSection = { ...section, ...updates };
    if (next.type !== 'chorus' && section.chorusRefId) {
      // Changing a referenced chorus section to another type inlines the effective
      // text first, so no content is lost when the reference is stripped.
      if (updates.text === undefined) {
        next.text = resolveLyricSectionText(data, section);
      }
      next.chorusRefId = null;
      next.overrideText = null;
    }
    return lyrics.map(item => (item.id === sectionId ? next : item));
  });
}

export function deleteLyricSection(
  data: MusicalProjectData,
  numberId: string,
  sectionId: string
): MusicalProjectData {
  return updateNumberLyrics(data, numberId, lyrics => {
    if (!lyrics.some(item => item.id === sectionId)) return null;
    return lyrics.filter(item => item.id !== sectionId);
  });
}

export function moveLyricSection(
  data: MusicalProjectData,
  numberId: string,
  sectionId: string,
  direction: 'up' | 'down'
): MusicalProjectData {
  return updateNumberLyrics(data, numberId, lyrics => {
    const ordered = [...lyrics].sort((a, b) => a.order - b.order);
    const index = ordered.findIndex(item => item.id === sectionId);
    const swapWith = direction === 'up' ? index - 1 : index + 1;
    if (index < 0 || swapWith < 0 || swapWith >= ordered.length) return null;
    const current = ordered[index];
    const neighbor = ordered[swapWith];
    return lyrics.map(item => {
      if (item.id === current.id) return { ...item, order: neighbor.order };
      if (item.id === neighbor.id) return { ...item, order: current.order };
      return item;
    });
  });
}

export function addChorusLibraryEntry(
  data: MusicalProjectData,
  title: string,
  text: string = ''
): MusicalProjectData {
  const trimmed = title.trim();
  if (!trimmed) return data;
  const entry: ChorusLibraryEntry = { id: createId('chorus'), title: trimmed, text };
  return { ...data, chorusLibrary: [...data.chorusLibrary, entry] };
}

export function updateChorusLibraryEntry(
  data: MusicalProjectData,
  entryId: string,
  updates: Partial<Omit<ChorusLibraryEntry, 'id'>>
): MusicalProjectData {
  if (!data.chorusLibrary.some(entry => entry.id === entryId)) return data;
  return {
    ...data,
    chorusLibrary: data.chorusLibrary.map(entry =>
      entry.id === entryId ? { ...entry, ...updates } : entry
    ),
  };
}

export function deleteChorusLibraryEntry(
  data: MusicalProjectData,
  entryId: string
): MusicalProjectData {
  if (!data.chorusLibrary.some(entry => entry.id === entryId)) return data;
  // Sections referencing the deleted entry are converted to inline sections with their
  // effective text, so deleting a library entry never silently drops lyric content.
  const numbers = data.numbers.map(number => ({
    ...number,
    lyrics: number.lyrics.map(section =>
      section.chorusRefId === entryId
        ? {
            ...section,
            text: resolveLyricSectionText(data, section),
            chorusRefId: null,
            overrideText: null,
          }
        : section
    ),
  }));
  return {
    ...data,
    numbers,
    chorusLibrary: data.chorusLibrary.filter(entry => entry.id !== entryId),
  };
}

export function linkLyricSectionToChorus(
  data: MusicalProjectData,
  numberId: string,
  sectionId: string,
  chorusId: string
): MusicalProjectData {
  if (!data.chorusLibrary.some(entry => entry.id === chorusId)) return data;
  return updateNumberLyrics(data, numberId, lyrics => {
    const section = lyrics.find(item => item.id === sectionId);
    if (!section || section.type !== 'chorus') return null;
    return lyrics.map(item =>
      item.id === sectionId ? { ...item, chorusRefId: chorusId, overrideText: null } : item
    );
  });
}

export function setLyricSectionOverride(
  data: MusicalProjectData,
  numberId: string,
  sectionId: string,
  overrideText: string | null
): MusicalProjectData {
  return updateNumberLyrics(data, numberId, lyrics => {
    const section = lyrics.find(item => item.id === sectionId);
    if (!section || !section.chorusRefId) return null;
    return lyrics.map(item => (item.id === sectionId ? { ...item, overrideText } : item));
  });
}

export function unlinkLyricSectionFromChorus(
  data: MusicalProjectData,
  numberId: string,
  sectionId: string
): MusicalProjectData {
  return updateNumberLyrics(data, numberId, lyrics => {
    const section = lyrics.find(item => item.id === sectionId);
    if (!section || !section.chorusRefId) return null;
    return lyrics.map(item =>
      item.id === sectionId
        ? {
            ...item,
            text: resolveLyricSectionText(data, section),
            chorusRefId: null,
            overrideText: null,
          }
        : item
    );
  });
}
