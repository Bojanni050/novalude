import {
  CharacterProfile,
  ChorusLibraryEntry,
  EpubChapter,
  LyricSection,
  LyricSectionAudio,
  LyricSectionType,
  MusicalAct,
  MusicalCastMember,
  MusicalCue,
  MusicalCueCategory,
  MusicalNumber,
  MusicalNumberType,
  MusicalProjectData,
  MusicalScene,
} from '../../types/project';

/** Max attached audio file size (10 MB); base64 inflates this by ~33% in musical.json. */
export const MAX_AUDIO_FILE_BYTES = 10 * 1024 * 1024;
/** Max accepted data-URL length, matching MAX_AUDIO_FILE_BYTES after base64 encoding. */
export const MAX_AUDIO_DATA_URL_LENGTH = Math.ceil((MAX_AUDIO_FILE_BYTES * 4) / 3) + 1024;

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

const MUSICAL_NUMBER_TYPES: MusicalNumberType[] = ['opening', 'solo', 'duet', 'ensemble', 'reprise', 'finale'];

function isMusicalNumberType(value: unknown): value is MusicalNumberType {
  return typeof value === 'string' && (MUSICAL_NUMBER_TYPES as string[]).includes(value);
}

const MUSICAL_CUE_CATEGORIES: MusicalCueCategory[] = ['music', 'choreography', 'lighting', 'sound', 'transition'];

function isMusicalCueCategory(value: unknown): value is MusicalCueCategory {
  return typeof value === 'string' && (MUSICAL_CUE_CATEGORIES as string[]).includes(value);
}

export function createDefaultMusicalData(
  chapters: EpubChapter[],
  actTitle: string = 'Act I'
): MusicalProjectData {
  const actId = createId('act');
  return {
    version: 6,
    enabled: true,
    acts: [{ id: actId, title: actTitle.trim() || 'Act I', order: 0 }],
    scenes: byChapterOrder(chapters).map(chapter => ({ id: chapter.id, actId })),
    numbers: [],
    chorusLibrary: [],
    cues: [],
  };
}

/**
 * Reconciles optional musical metadata with the manuscript's current chapters.
 * New chapters become unassigned scenes; deleted scenes detach their numbers.
 * When a characters list is provided, cast links to deleted characters are pruned.
 * Returns the original object when nothing changed to keep renders and saves stable.
 */
export function reconcileMusicalData(
  data: MusicalProjectData,
  chapters: EpubChapter[],
  characters?: CharacterProfile[]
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
  const characterIds = characters ? new Set(characters.map(character => character.id)) : null;
  const numbers = data.numbers.map(number => {
    let next = number;
    if (next.sceneId !== null && !chapterIds.has(next.sceneId)) {
      numbersChanged = true;
      next = { ...next, sceneId: null };
    }
    if (characterIds) {
      const currentCast = next.cast || [];
      const cast = currentCast.filter(member => characterIds.has(member.characterId));
      if (cast.length !== currentCast.length) {
        numbersChanged = true;
        next = { ...next, cast };
      }
      const currentLyrics = next.lyrics || [];
      const lyrics = currentLyrics.map(section => {
        const current = section.cast || [];
        const sectionCast = current.filter(id => characterIds.has(id));
        return sectionCast.length === current.length ? section : { ...section, cast: sectionCast };
      });
      if (lyrics.some((section, index) => section !== currentLyrics[index])) {
        numbersChanged = true;
        next = { ...next, lyrics };
      }
    }
    return next;
  });

  let cuesChanged = false;
  const cues = (data.cues || []).map(cue => {
    if (cue.sceneId !== null && !chapterIds.has(cue.sceneId)) {
      cuesChanged = true;
      return { ...cue, sceneId: null };
    }
    return cue;
  });

  if (!scenesChanged && !numbersChanged && !cuesChanged) {
    return data;
  }

  return {
    ...data,
    scenes: scenesChanged ? scenes : data.scenes,
    numbers: numbersChanged ? numbers : data.numbers,
    cues: cuesChanged ? cues : data.cues,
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
  sceneId: string | null = null,
  type: MusicalNumberType | null = null
): MusicalProjectData {
  const trimmed = title.trim();
  if (!trimmed) return data;
  const number: MusicalNumber = {
    id: createId('number'),
    title: trimmed,
    sceneId: sceneId && data.scenes.some(scene => scene.id === sceneId) ? sceneId : null,
    order: nextOrder(data.numbers),
    type: isMusicalNumberType(type) ? type : null,
    lyrics: [],
    cast: [],
  };
  return { ...data, numbers: [...data.numbers, number] };
}

export function updateMusicalNumber(
  data: MusicalProjectData,
  numberId: string,
  updates: Partial<Omit<MusicalNumber, 'id' | 'lyrics' | 'cast'>>
): MusicalProjectData {
  const normalizedUpdates = { ...updates };
  if (
    normalizedUpdates.sceneId !== undefined &&
    normalizedUpdates.sceneId !== null &&
    !data.scenes.some(scene => scene.id === normalizedUpdates.sceneId)
  ) {
    normalizedUpdates.sceneId = null;
  }
  if (normalizedUpdates.type !== undefined && !isMusicalNumberType(normalizedUpdates.type)) {
    normalizedUpdates.type = null;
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
  chapters: EpubChapter[],
  characters?: CharacterProfile[]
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
  const characterIds = characters ? new Set(characters.map(character => character.id)) : undefined;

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
      type: isMusicalNumberType(item.type) ? item.type : null,
      lyrics: parseLyricSections(item.lyrics, chorusIds, characterIds),
      cast: parseCast(item.cast, characterIds),
    });
  });

  const cues = parseCues(record.cues);

  const normalized: MusicalProjectData = {
    ...record,
    version: 6,
    enabled: record.enabled !== false,
    acts,
    scenes,
    numbers,
    chorusLibrary,
    cues,
  };
  return reconcileMusicalData(normalized, chapters, characters);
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

function parseLyricSections(
  raw: unknown,
  chorusIds: Set<string>,
  characterIds?: Set<string>
): LyricSection[] {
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
      cast: parseSectionCast(item.cast, characterIds),
      audio: parseSectionAudio(item.audio),
    });
  });
  return sections;
}

/** Parses an attached audio clip; rejects malformed or oversized data URLs. */
function parseSectionAudio(raw: unknown): LyricSectionAudio | null {
  const item = asRecord(raw);
  if (!item) return null;
  const name = typeof item.name === 'string' ? item.name.trim() : '';
  const dataUrl = typeof item.dataUrl === 'string' ? item.dataUrl : '';
  if (!name || !dataUrl) return null;
  if (!dataUrl.startsWith('data:') || !dataUrl.includes(';base64,')) return null;
  if (dataUrl.length > MAX_AUDIO_DATA_URL_LENGTH) return null;
  return { name, dataUrl };
}

/** Parses a lyric section's cast: unique character IDs, optionally pruned to known characters. */
function parseSectionCast(raw: unknown, characterIds?: Set<string>): string[] {
  const cast: string[] = [];
  const seen = new Set<string>();
  const rawCast = Array.isArray(raw) ? raw : [];
  rawCast.forEach(value => {
    if (typeof value !== 'string') return;
    const id = value.trim();
    if (!id || seen.has(id)) return;
    if (characterIds && !characterIds.has(id)) return;
    seen.add(id);
    cast.push(id);
  });
  return cast;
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
      cast: [],
      audio: null,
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

/**
 * Sets the cast of one lyric section. An empty list means the section inherits
 * the number's cast (everyone sings); a filled list overrides it.
 */
export function setSectionCast(
  data: MusicalProjectData,
  numberId: string,
  sectionId: string,
  characterIds: string[]
): MusicalProjectData {
  const cast: string[] = [];
  const seen = new Set<string>();
  characterIds.forEach(value => {
    const id = value.trim();
    if (!id || seen.has(id)) return;
    seen.add(id);
    cast.push(id);
  });
  return updateNumberLyrics(data, numberId, lyrics => {
    const section = lyrics.find(item => item.id === sectionId);
    if (!section) return null;
    return lyrics.map(item => (item.id === sectionId ? { ...item, cast } : item));
  });
}

/**
 * Attaches (or with null, removes) an audio clip on one lyric section.
 * Invalid or oversized data URLs are rejected and leave the data unchanged.
 */
export function setSectionAudio(
  data: MusicalProjectData,
  numberId: string,
  sectionId: string,
  audio: LyricSectionAudio | null
): MusicalProjectData {
  let normalized: LyricSectionAudio | null = null;
  if (audio !== null) {
    const name = audio.name.trim();
    const dataUrl = audio.dataUrl;
    if (!name || !dataUrl.startsWith('data:') || !dataUrl.includes(';base64,')) return data;
    if (dataUrl.length > MAX_AUDIO_DATA_URL_LENGTH) return data;
    normalized = { name, dataUrl };
  }
  return updateNumberLyrics(data, numberId, lyrics => {
    const section = lyrics.find(item => item.id === sectionId);
    if (!section) return null;
    return lyrics.map(item => (item.id === sectionId ? { ...item, audio: normalized } : item));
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

function parseCast(raw: unknown, characterIds?: Set<string>): MusicalCastMember[] {
  const members: MusicalCastMember[] = [];
  const seen = new Set<string>();
  const rawMembers = Array.isArray(raw) ? raw : [];
  rawMembers.forEach(value => {
    const item = asRecord(value);
    if (!item || typeof item.characterId !== 'string' || !item.characterId) return;
    if (seen.has(item.characterId)) return;
    if (characterIds && !characterIds.has(item.characterId)) return;
    seen.add(item.characterId);
    members.push({
      characterId: item.characterId,
      vocalRange: typeof item.vocalRange === 'string' ? item.vocalRange : null,
      notes: typeof item.notes === 'string' ? item.notes : null,
    });
  });
  return members;
}

function updateNumberCast(
  data: MusicalProjectData,
  numberId: string,
  update: (cast: MusicalCastMember[]) => MusicalCastMember[] | null
): MusicalProjectData {
  const number = data.numbers.find(item => item.id === numberId);
  if (!number) return data;
  const nextCast = update(number.cast || []);
  if (!nextCast) return data;
  return {
    ...data,
    numbers: data.numbers.map(item =>
      item.id === numberId ? { ...item, cast: nextCast } : item
    ),
  };
}

export function addCastMember(
  data: MusicalProjectData,
  numberId: string,
  characterId: string,
  vocalRange: string | null = null,
  notes: string | null = null
): MusicalProjectData {
  const trimmedId = characterId.trim();
  if (!trimmedId) return data;
  return updateNumberCast(data, numberId, cast => {
    if (cast.some(member => member.characterId === trimmedId)) return null;
    return [...cast, { characterId: trimmedId, vocalRange, notes }];
  });
}

export function updateCastMember(
  data: MusicalProjectData,
  numberId: string,
  characterId: string,
  updates: Partial<Omit<MusicalCastMember, 'characterId'>>
): MusicalProjectData {
  return updateNumberCast(data, numberId, cast => {
    if (!cast.some(member => member.characterId === characterId)) return null;
    return cast.map(member =>
      member.characterId === characterId ? { ...member, ...updates } : member
    );
  });
}

export function removeCastMember(
  data: MusicalProjectData,
  numberId: string,
  characterId: string
): MusicalProjectData {
  return updateNumberCast(data, numberId, cast => {
    if (!cast.some(member => member.characterId === characterId)) return null;
    return cast.filter(member => member.characterId !== characterId);
  });
}

function parseCues(raw: unknown): MusicalCue[] {
  const cues: MusicalCue[] = [];
  const ids = new Set<string>();
  const rawCues = Array.isArray(raw) ? raw : [];
  rawCues.forEach((value, index) => {
    const item = asRecord(value);
    if (!item || typeof item.id !== 'string' || !item.id || ids.has(item.id)) return;
    ids.add(item.id);
    cues.push({
      id: item.id,
      sceneId: typeof item.sceneId === 'string' ? item.sceneId : null,
      category: isMusicalCueCategory(item.category) ? item.category : null,
      description: typeof item.description === 'string' ? item.description : '',
      time: typeof item.time === 'string' ? item.time : null,
      order: typeof item.order === 'number' && Number.isFinite(item.order) ? item.order : index,
    });
  });
  return cues;
}

function nextCueOrder(cues: MusicalCue[], sceneId: string | null): number {
  return cues
    .filter(cue => cue.sceneId === sceneId)
    .reduce((max, cue) => Math.max(max, cue.order), -1) + 1;
}

export function addCue(
  data: MusicalProjectData,
  sceneId: string | null,
  category: MusicalCueCategory,
  description: string,
  time: string | null = null
): MusicalProjectData {
  const trimmed = description.trim();
  if (!trimmed) return data;
  if (!isMusicalCueCategory(category)) return data;
  if (sceneId !== null && !data.scenes.some(scene => scene.id === sceneId)) return data;
  const cue: MusicalCue = {
    id: createId('cue'),
    sceneId,
    category,
    description: trimmed,
    time,
    order: nextCueOrder(data.cues || [], sceneId),
  };
  return { ...data, cues: [...(data.cues || []), cue] };
}

export function updateCue(
  data: MusicalProjectData,
  cueId: string,
  updates: Partial<Omit<MusicalCue, 'id'>>
): MusicalProjectData {
  const cues = data.cues || [];
  const existing = cues.find(cue => cue.id === cueId);
  if (!existing) return data;
  const normalizedUpdates = { ...updates };
  if (
    normalizedUpdates.sceneId !== undefined &&
    normalizedUpdates.sceneId !== null &&
    !data.scenes.some(scene => scene.id === normalizedUpdates.sceneId)
  ) {
    normalizedUpdates.sceneId = null;
  }
  if (
    normalizedUpdates.category !== undefined &&
    normalizedUpdates.category !== null &&
    !isMusicalCueCategory(normalizedUpdates.category)
  ) {
    normalizedUpdates.category = null;
  }
  // Bij een scène-wissel achteraan de doelscène plaatsen,
  // tenzij de aanroeper zelf een order meegeeft.
  if (
    normalizedUpdates.sceneId !== undefined &&
    normalizedUpdates.sceneId !== existing.sceneId &&
    normalizedUpdates.order === undefined
  ) {
    normalizedUpdates.order = nextCueOrder(cues, normalizedUpdates.sceneId);
  }
  return {
    ...data,
    cues: cues.map(cue =>
      cue.id === cueId ? { ...cue, ...normalizedUpdates } : cue
    ),
  };
}

export function deleteCue(data: MusicalProjectData, cueId: string): MusicalProjectData {
  return { ...data, cues: (data.cues || []).filter(cue => cue.id !== cueId) };
}

export function moveCue(
  data: MusicalProjectData,
  cueId: string,
  direction: 'up' | 'down'
): MusicalProjectData {
  const cues = data.cues || [];
  const cue = cues.find(item => item.id === cueId);
  if (!cue) return data;
  // Wissel alleen met de buur binnen dezelfde scène
  const sceneCues = cues
    .filter(item => item.sceneId === cue.sceneId)
    .sort((a, b) => a.order - b.order);
  const index = sceneCues.findIndex(item => item.id === cueId);
  const swapWith = direction === 'up' ? index - 1 : index + 1;
  if (index < 0 || swapWith < 0 || swapWith >= sceneCues.length) return data;
  const neighbor = sceneCues[swapWith];
  return {
    ...data,
    cues: cues.map(item => {
      if (item.id === cue.id) return { ...item, order: neighbor.order };
      if (item.id === neighbor.id) return { ...item, order: cue.order };
      return item;
    }),
  };
}
