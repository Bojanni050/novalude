import { describe, expect, it } from 'vitest';
import { EpubChapter, MusicalCueCategory } from '../../../types/project';
import {
  addCue,
  createDefaultMusicalData,
  deleteCue,
  moveCue,
  normalizeMusicalData,
  reconcileMusicalData,
  updateCue,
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

describe('musicalModel cues', () => {
  it('adds cues with per-scene order and validates input', () => {
    const chapters = [chapter('a', 0), chapter('b', 1)];
    let data = createDefaultMusicalData(chapters);
    data = addCue(data, 'a', 'music', 'Overture starts', '0:00');
    data = addCue(data, 'a', 'lighting', 'Lights up on scene', null);
    data = addCue(data, 'b', 'sound', 'Thunder', '1:30');

    expect(data.cues).toHaveLength(3);
    expect(data.cues[0]).toMatchObject({ sceneId: 'a', category: 'music', description: 'Overture starts', time: '0:00', order: 0 });
    expect(data.cues[1]).toMatchObject({ sceneId: 'a', order: 1 });
    expect(data.cues[2]).toMatchObject({ sceneId: 'b', order: 0 });

    expect(addCue(data, 'a', 'music', '   ')).toBe(data);
    const badCategory = 'pyro' as unknown as MusicalCueCategory;
    expect(addCue(data, 'a', badCategory, 'Boom')).toBe(data);
    expect(addCue(data, 'missing-scene', 'music', 'Nope')).toBe(data);

    const unassigned = addCue(data, null, 'transition', 'Scene change');
    expect(unassigned.cues[3]).toMatchObject({ sceneId: null, category: 'transition' });
  });

  it('updates cues with validation', () => {
    let data = createDefaultMusicalData([chapter('a', 0)]);
    data = addCue(data, 'a', 'music', 'Cue one');
    const cueId = data.cues[0].id;

    const updated = updateCue(data, cueId, { description: 'Cue one revised', time: '2:00', category: 'lighting' });
    expect(updated.cues[0]).toMatchObject({ description: 'Cue one revised', time: '2:00', category: 'lighting' });

    const badScene = updateCue(data, cueId, { sceneId: 'missing' });
    expect(badScene.cues[0].sceneId).toBeNull();

    const badCategory = updateCue(data, cueId, { category: 'pyro' as unknown as MusicalCueCategory });
    expect(badCategory.cues[0].category).toBeNull();
  });

  it('deletes cues', () => {
    let data = createDefaultMusicalData([chapter('a', 0)]);
    data = addCue(data, 'a', 'music', 'Cue one');
    const cueId = data.cues[0].id;
    const deleted = deleteCue(data, cueId);
    expect(deleted.cues).toHaveLength(0);
  });

  it('moves cues only within the same scene', () => {
    const chapters = [chapter('a', 0), chapter('b', 1)];
    let data = createDefaultMusicalData(chapters);
    data = addCue(data, 'a', 'music', 'A1');
    data = addCue(data, 'a', 'lighting', 'A2');
    data = addCue(data, 'b', 'sound', 'B1');
    const [a1, a2, b1] = data.cues.map(cue => cue.id);

    const moved = moveCue(data, a2, 'up');
    const sceneA = moved.cues
      .filter(cue => cue.sceneId === 'a')
      .sort((x, y) => x.order - y.order)
      .map(cue => cue.id);
    expect(sceneA).toEqual([a2, a1]);
    expect(moved.cues.find(cue => cue.id === b1)?.order).toBe(0);

    expect(moveCue(moved, a2, 'up')).toBe(moved);
    expect(moveCue(moved, b1, 'down')).toBe(moved);
    expect(moveCue(moved, 'missing', 'up')).toBe(moved);
  });

  it('appends a cue at the end of the target scene when it changes scene', () => {
    const chapters = [chapter('a', 0), chapter('b', 1)];
    let data = createDefaultMusicalData(chapters);
    data = addCue(data, 'a', 'music', 'A1');
    data = addCue(data, 'a', 'lighting', 'A2');
    data = addCue(data, 'b', 'sound', 'B1');
    data = addCue(data, 'b', 'transition', 'B2');
    data = addCue(data, null, 'music', 'U1');
    const [a1, a2, b1, b2, u1] = data.cues.map(cue => cue.id);

    // A1 verhuist naar scène b: achter B1 en B2
    const moved = updateCue(data, a1, { sceneId: 'b' });
    const cueA1 = moved.cues.find(cue => cue.id === a1);
    expect(cueA1?.sceneId).toBe('b');
    expect(cueA1?.order).toBe(2);
    const sceneB = moved.cues
      .filter(cue => cue.sceneId === 'b')
      .sort((x, y) => x.order - y.order)
      .map(cue => cue.id);
    expect(sceneB).toEqual([b1, b2, a1]);
    // Overgebleven cues in scène a behouden hun order
    expect(moved.cues.find(cue => cue.id === a2)?.order).toBe(1);

    // Verhuizen naar unassigned: achter U1
    const unassigned = updateCue(data, b2, { sceneId: null });
    const cueB2 = unassigned.cues.find(cue => cue.id === b2);
    expect(cueB2?.sceneId).toBeNull();
    expect(cueB2?.order).toBe(1);
    const unassignedIds = unassigned.cues
      .filter(cue => cue.sceneId === null)
      .sort((x, y) => x.order - y.order)
      .map(cue => cue.id);
    expect(unassignedIds).toEqual([u1, b2]);

    // Zelfde scène of alleen tekst wijzigen: order blijft ongemoeid
    const sameScene = updateCue(data, a2, { sceneId: 'a', description: 'A2 revised' });
    expect(sameScene.cues.find(cue => cue.id === a2)?.order).toBe(1);
    const textOnly = updateCue(data, a1, { description: 'A1 revised' });
    expect(textOnly.cues.find(cue => cue.id === a1)?.order).toBe(0);

    // Onbekende cue: data ongewijzigd
    expect(updateCue(data, 'missing', { description: 'x' })).toBe(data);
  });

  it('detaches cues of deleted scenes during reconcile', () => {
    const chapters = [chapter('a', 0), chapter('b', 1)];
    let data = createDefaultMusicalData(chapters);
    data = addCue(data, 'a', 'music', 'Cue A');
    data = addCue(data, 'b', 'sound', 'Cue B');

    expect(reconcileMusicalData(data, chapters)).toBe(data);

    const afterDelete = reconcileMusicalData(data, [chapter('b', 0)]);
    const cueA = afterDelete.cues.find(cue => cue.description === 'Cue A');
    const cueB = afterDelete.cues.find(cue => cue.description === 'Cue B');
    expect(cueA?.sceneId).toBeNull();
    expect(cueB?.sceneId).toBe('b');
  });

  it('upgrades v3 JSON and sanitizes untrusted cue data', () => {
    const chapters = [chapter('a', 0)];
    const v3 = normalizeMusicalData({
      version: 3,
      enabled: true,
      acts: [{ id: 'act-1', title: 'One', order: 0 }],
      scenes: [{ id: 'a', actId: 'act-1' }],
      numbers: [],
      chorusLibrary: [],
    }, chapters);

    expect(v3?.version).toBe(5);
    expect(v3?.cues).toEqual([]);

    const dirty = normalizeMusicalData({
      enabled: true,
      cues: [
        { id: 'c1', sceneId: 'a', category: 'lighting', description: 'Lights', time: '1:00', order: 0 },
        { id: 'c1', category: 'music' },
        { id: 'c2', sceneId: 'a', category: 'pyro', description: 42 },
        { id: 'c3', sceneId: 123, category: 'sound', description: 'Beep', time: 5 },
      ],
    }, chapters);

    expect(dirty?.cues).toHaveLength(3);
    expect(dirty?.cues[0]).toMatchObject({ category: 'lighting', description: 'Lights', time: '1:00' });
    expect(dirty?.cues[1]).toMatchObject({ category: null, description: '', sceneId: 'a' });
    expect(dirty?.cues[2]).toMatchObject({ category: 'sound', description: 'Beep', sceneId: null, time: null });
  });
});
