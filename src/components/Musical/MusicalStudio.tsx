import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  BookOpen,
  Edit3,
  FileText,
  GanttChart,
  Layers,
  Library,
  Link2,
  List,
  ListOrdered,
  Music2,
  Paperclip,
  Pause,
  Play,
  Plus,
  Power,
  Trash2,
  Unlink,
  Users,
  X,
} from 'lucide-react';
import { useEpub } from '../../context/EpubContext';
import { useTranslation } from '../../i18n/I18nContext';
import { saveFileWithDialog } from '../../services/native/tauriFs';
import { LyricSection, LyricSectionType, MusicalCue, MusicalCueCategory, MusicalNumberType, MusicalProjectData } from '../../types/project';
import {
  buildCueSheetDocx,
  buildCueSheetMarkdown,
  buildLibrettoDocx,
  buildLibrettoMarkdown,
  buildLyricsDocx,
  buildLyricsMarkdown,
  MusicalExportLabels,
  MusicalExportSource,
  sanitizeFilename,
} from '../../services/musical/musicalExport';
import { syllablesPerLine } from '../../services/musical/syllables';
import {
  MAX_AUDIO_FILE_BYTES,
  addCastMember,
  addChorusLibraryEntry,
  addCue,
  addLyricSection,
  addMusicalAct,
  addMusicalNumber,
  assignMusicalScene,
  createDefaultMusicalData,
  deleteChorusLibraryEntry,
  deleteCue,
  deleteLyricSection,
  deleteMusicalAct,
  deleteMusicalNumber,
  linkLyricSectionToChorus,
  moveCue,
  moveLyricSection,
  removeCastMember,
  resolveLyricSectionText,
  setLyricSectionOverride,
  setSectionAudio,
  setSectionCast,
  unlinkLyricSectionFromChorus,
  updateCastMember,
  updateChorusLibraryEntry,
  updateCue,
  updateLyricSection,
  updateMusicalAct,
  updateMusicalNumber,
} from '../../services/musical/musicalModel';
import './MusicalStudio.css';

export const MusicalStudio: React.FC = () => {
  const {
    book,
    musical,
    characters,
    updateMusicalData,
    setActiveChapterId,
    setViewMode,
  } = useEpub();
  const { t } = useTranslation();
  const [newActTitle, setNewActTitle] = useState('');
  const [newNumberTitle, setNewNumberTitle] = useState('');
  const [newNumberSceneId, setNewNumberSceneId] = useState('');
  const [expandedNumberId, setExpandedNumberId] = useState<string | null>(null);
  const [expandedCastNumberId, setExpandedCastNumberId] = useState<string | null>(null);
  const [newSectionType, setNewSectionType] = useState<LyricSectionType>('verse');
  const [newChorusTitle, setNewChorusTitle] = useState('');
  const [newChorusText, setNewChorusText] = useState('');
  const [newCastCharacterId, setNewCastCharacterId] = useState('');
  const [cueView, setCueView] = useState<'list' | 'timeline'>('list');
  const [newCueSceneId, setNewCueSceneId] = useState('');
  const [newCueCategory, setNewCueCategory] = useState<MusicalCueCategory>('music');
  const [newCueDescription, setNewCueDescription] = useState('');
  const [newCueTime, setNewCueTime] = useState('');
  const [exportStatus, setExportStatus] = useState<string | null>(null);
  const [exportFormat, setExportFormat] = useState<'docx' | 'md'>('docx');
  const [expandedSectionCastId, setExpandedSectionCastId] = useState<string | null>(null);
  const [playingSectionId, setPlayingSectionId] = useState<string | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    return () => {
      audioRef.current?.pause();
    };
  }, []);

  const chapters = useMemo(
    () => [...(book?.chapters || [])].sort((a, b) => a.order - b.order),
    [book]
  );
  const acts = useMemo(
    () => [...(musical?.acts || [])].sort((a, b) => a.order - b.order),
    [musical]
  );
  const numbers = useMemo(
    () => [...(musical?.numbers || [])].sort((a, b) => a.order - b.order),
    [musical]
  );
  const sceneById = useMemo(
    () => new Map((musical?.scenes || []).map(scene => [scene.id, scene])),
    [musical]
  );
  const actById = useMemo(
    () => new Map((musical?.acts || []).map(act => [act.id, act])),
    [musical]
  );
  const chorusLibrary = useMemo(
    () => musical?.chorusLibrary || [],
    [musical]
  );
  const chorusUsageById = useMemo(() => {
    const counts = new Map<string, number>();
    (musical?.numbers || []).forEach(number => {
      number.lyrics.forEach(section => {
        if (section.chorusRefId) {
          counts.set(section.chorusRefId, (counts.get(section.chorusRefId) || 0) + 1);
        }
      });
    });
    return counts;
  }, [musical]);
  const sectionTypeLabel = (type: LyricSectionType) =>
    type === 'verse'
      ? t('musical.verse')
      : type === 'chorus'
        ? t('musical.chorus')
        : t('musical.bridge');
  const characterById = useMemo(
    () => new Map(characters.map(character => [character.id, character])),
    [characters]
  );
  const cues = useMemo(
    () => musical?.cues || [],
    [musical]
  );
  const cuesByScene = useMemo(() => {
    const map = new Map<string | null, MusicalCue[]>();
    cues.forEach(cue => {
      const list = map.get(cue.sceneId) || [];
      list.push(cue);
      map.set(cue.sceneId, list);
    });
    map.forEach(list => list.sort((a, b) => a.order - b.order));
    return map;
  }, [cues]);
  const categoryLabel = (category: MusicalCueCategory | null) => {
    switch (category) {
      case 'music':
        return t('musical.categoryMusic');
      case 'choreography':
        return t('musical.categoryChoreography');
      case 'lighting':
        return t('musical.categoryLighting');
      case 'sound':
        return t('musical.categorySound');
      case 'transition':
        return t('musical.categoryTransition');
      default:
        return t('musical.uncategorized');
    }
  };
  const numberTypeLabel = (type: MusicalNumberType | null) => {
    switch (type) {
      case 'opening':
        return t('musical.typeOpening');
      case 'solo':
        return t('musical.typeSolo');
      case 'duet':
        return t('musical.typeDuet');
      case 'ensemble':
        return t('musical.typeEnsemble');
      case 'reprise':
        return t('musical.typeReprise');
      case 'finale':
        return t('musical.typeFinale');
      default:
        return t('musical.untyped');
    }
  };
  const syllableSummary = (text: string): string => {
    const perLine = syllablesPerLine(text);
    const total = perLine.reduce((sum, count) => sum + count, 0);
    const nonEmpty = perLine.filter(count => count > 0);
    if (nonEmpty.length <= 1) return `${total} ${t('musical.syllables')}`;
    return `${nonEmpty.join(' · ')} = ${total} ${t('musical.syllables')}`;
  };

  if (!book) return null;

  const commit = (next: MusicalProjectData) => {
    if (musical && next !== musical) {
      updateMusicalData(next);
    }
  };

  const handleEnable = () => {
    if (musical) {
      updateMusicalData({ ...musical, enabled: true });
    } else {
      updateMusicalData(createDefaultMusicalData(book.chapters, t('musical.defaultAct')));
    }
  };

  const handleAddAct = (event: React.FormEvent) => {
    event.preventDefault();
    if (!musical || !newActTitle.trim()) return;
    const next = addMusicalAct(musical, newActTitle);
    commit(next);
    if (next !== musical) setNewActTitle('');
  };

  const handleAddNumber = (event: React.FormEvent) => {
    event.preventDefault();
    if (!musical || !newNumberTitle.trim()) return;
    const next = addMusicalNumber(
      musical,
      newNumberTitle,
      newNumberSceneId || null
    );
    commit(next);
    if (next !== musical) {
      setNewNumberTitle('');
      setNewNumberSceneId('');
    }
  };

  const handleAddSection = (numberId: string) => {
    if (!musical) return;
    commit(addLyricSection(musical, numberId, newSectionType));
  };

  const handleAddChorus = (event: React.FormEvent) => {
    event.preventDefault();
    if (!musical || !newChorusTitle.trim()) return;
    const next = addChorusLibraryEntry(musical, newChorusTitle, newChorusText);
    commit(next);
    if (next !== musical) {
      setNewChorusTitle('');
      setNewChorusText('');
    }
  };

  const handleAddCastMember = (numberId: string) => {
    if (!musical || !newCastCharacterId) return;
    const next = addCastMember(musical, numberId, newCastCharacterId);
    commit(next);
    if (next !== musical) setNewCastCharacterId('');
  };

  const handleAddCue = (event: React.FormEvent) => {
    event.preventDefault();
    if (!musical || !newCueDescription.trim()) return;
    const next = addCue(
      musical,
      newCueSceneId || null,
      newCueCategory,
      newCueDescription,
      newCueTime.trim() || null
    );
    commit(next);
    if (next !== musical) {
      setNewCueDescription('');
      setNewCueTime('');
    }
  };

  const renderCueRow = (data: MusicalProjectData, cue: MusicalCue) => (
    <div className="musical-cue-row" key={cue.id} data-testid={`musical-cue-${cue.id}`}>
      <span className={`musical-cue-badge musical-cue-badge--${cue.category || 'none'}`}>
        {categoryLabel(cue.category)}
      </span>
      <input
        className="musical-input musical-cue-row__description"
        value={cue.description}
        aria-label={t('musical.cueDescriptionLabel')}
        onChange={event => commit(updateCue(data, cue.id, { description: event.target.value }))}
      />
      <input
        className="musical-input musical-cue-row__time"
        value={cue.time || ''}
        placeholder={t('musical.cueTimePlaceholder')}
        aria-label={t('musical.cueTimeLabel')}
        onChange={event => commit(updateCue(data, cue.id, { time: event.target.value || null }))}
      />
      <select
        className="musical-select musical-cue-row__scene"
        value={cue.sceneId || ''}
        aria-label={t('musical.cueSceneLabel')}
        onChange={event => commit(updateCue(data, cue.id, { sceneId: event.target.value || null }))}
      >
        <option value="">{t('musical.unassigned')}</option>
        {chapters.map(chapter => (
          <option key={chapter.id} value={chapter.id}>
            {chapter.title}
          </option>
        ))}
      </select>
      <button
        type="button"
        className="musical-icon-button"
        aria-label={t('musical.moveCueUp')}
        title={t('musical.moveCueUp')}
        onClick={() => commit(moveCue(data, cue.id, 'up'))}
      >
        <ArrowUp size={14} />
      </button>
      <button
        type="button"
        className="musical-icon-button"
        aria-label={t('musical.moveCueDown')}
        title={t('musical.moveCueDown')}
        onClick={() => commit(moveCue(data, cue.id, 'down'))}
      >
        <ArrowDown size={14} />
      </button>
      <button
        type="button"
        className="musical-icon-button musical-icon-button--danger"
        aria-label={t('common.delete')}
        title={t('common.delete')}
        onClick={() => {
          if (window.confirm(t('musical.deleteCueConfirm'))) {
            commit(deleteCue(data, cue.id));
          }
        }}
      >
        <Trash2 size={14} />
      </button>
    </div>
  );

  const handleExport = async (kind: 'libretto' | 'lyrics' | 'cueSheet') => {
    if (!book || !musical) return;
    const labels: MusicalExportLabels = {
      libretto: t('musical.exportLibretto'),
      lyrics: t('musical.exportLyrics'),
      cueSheet: t('musical.exportCueSheet'),
      cast: t('musical.exportCast'),
      unassigned: t('musical.unassigned'),
      noCues: t('musical.noCues'),
      time: t('musical.cueTimeLabel'),
      category: t('musical.cueCategory'),
      description: t('musical.cueDescriptionLabel'),
      sectionLabel: sectionTypeLabel,
      categoryLabel,
      numberTypeLabel,
    };
    const source: MusicalExportSource = {
      title: book.metadata.title,
      chapters: book.chapters.map(chapter => ({
        id: chapter.id,
        title: chapter.title,
        content: chapter.content,
        order: chapter.order,
      })),
      characters: characters.map(character => ({ id: character.id, name: character.name })),
      data: musical,
      labels,
    };
    const suffixes = { libretto: 'libretto', lyrics: 'lyrics', cueSheet: 'cue-sheet' };
    const isMarkdown = exportFormat === 'md';
    const filename = `${sanitizeFilename(book.metadata.title)}-${suffixes[kind]}.${isMarkdown ? 'md' : 'docx'}`;
    try {
      const content = isMarkdown
        ? { libretto: buildLibrettoMarkdown, lyrics: buildLyricsMarkdown, cueSheet: buildCueSheetMarkdown }[kind](source)
        : await { libretto: buildLibrettoDocx, lyrics: buildLyricsDocx, cueSheet: buildCueSheetDocx }[kind](source);
      const result = await saveFileWithDialog(
        filename,
        isMarkdown
          ? { name: 'Markdown', extensions: ['md'], mimeType: 'text/markdown' }
          : {
              name: 'Word document',
              extensions: ['docx'],
              mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
            },
        content
      );
      if (result.saved) {
        setExportStatus(t('musical.exportSaved', { name: result.fileName || filename }));
        window.setTimeout(() => setExportStatus(null), 8000);
      }
    } catch (error) {
      console.error('Musical export failed', error);
      setExportStatus(t('musical.exportFailed'));
    }
  };

  const toggleSectionAudio = (section: LyricSection) => {
    if (!section.audio) return;
    if (playingSectionId === section.id) {
      audioRef.current?.pause();
      setPlayingSectionId(null);
      return;
    }
    audioRef.current?.pause();
    const audio = new Audio(section.audio.dataUrl);
    audioRef.current = audio;
    audio.onended = () => setPlayingSectionId(null);
    audio.onerror = () => setPlayingSectionId(null);
    setPlayingSectionId(section.id);
    void audio.play().catch(() => setPlayingSectionId(null));
  };

  const handleAudioFile = (
    event: React.ChangeEvent<HTMLInputElement>,
    numberId: string,
    sectionId: string
  ) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file || !musical) return;
    if (file.size > MAX_AUDIO_FILE_BYTES) {
      setExportStatus(t('musical.audioTooLarge', { max: String(Math.round(MAX_AUDIO_FILE_BYTES / (1024 * 1024))) }));
      window.setTimeout(() => setExportStatus(null), 8000);
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        commit(setSectionAudio(musical, numberId, sectionId, { name: file.name, dataUrl: reader.result }));
      }
    };
    reader.onerror = () => {
      setExportStatus(t('musical.audioLoadFailed'));
      window.setTimeout(() => setExportStatus(null), 8000);
    };
    reader.readAsDataURL(file);
  };

  const isEnabled = Boolean(musical?.enabled);

  return (
    <div className="musical-studio" data-testid="musical-studio">
      <header className="musical-studio__header">
        <div className="musical-studio__heading">
          <span className="musical-studio__heading-icon"><Music2 size={24} /></span>
          <div>
            <h1>{t('musical.title')}</h1>
            <p>{t('musical.subtitle')}</p>
          </div>
        </div>
        {isEnabled && musical && (
          <div className="musical-studio__actions">
            <div
              className="musical-view-toggle musical-format-toggle"
              role="group"
              aria-label={t('musical.exportFormat')}
            >
              <button
                type="button"
                className={exportFormat === 'docx' ? 'active' : ''}
                aria-pressed={exportFormat === 'docx'}
                onClick={() => setExportFormat('docx')}
              >
                DOCX
              </button>
              <button
                type="button"
                className={exportFormat === 'md' ? 'active' : ''}
                aria-pressed={exportFormat === 'md'}
                onClick={() => setExportFormat('md')}
              >
                MD
              </button>
            </div>
            <div className="musical-export-group" role="group" aria-label={t('musical.exports')}>
              <button
                type="button"
                className="btn btn-sm btn-ghost"
                onClick={() => void handleExport('libretto')}
              >
                <BookOpen size={14} />
                <span>{t('musical.exportLibretto')}</span>
              </button>
              <button
                type="button"
                className="btn btn-sm btn-ghost"
                onClick={() => void handleExport('lyrics')}
              >
                <FileText size={14} />
                <span>{t('musical.exportLyrics')}</span>
              </button>
              <button
                type="button"
                className="btn btn-sm btn-ghost"
                onClick={() => void handleExport('cueSheet')}
              >
                <ListOrdered size={14} />
                <span>{t('musical.exportCueSheet')}</span>
              </button>
            </div>
            <button
              type="button"
              className="btn btn-sm btn-ghost musical-disable-button"
              onClick={() => musical && updateMusicalData({ ...musical, enabled: false })}
            >
              <Power size={14} />
              <span>{t('musical.disable')}</span>
            </button>
          </div>
        )}
      </header>
      {exportStatus && (
        <p className="musical-export-status" role="status">
          {exportStatus}
        </p>
      )}

      {!isEnabled || !musical ? (
        <div className="musical-empty-state">
          <span className="musical-empty-state__icon"><Music2 size={42} strokeWidth={1.4} /></span>
          <h2>{musical ? t('musical.disabledTitle') : t('musical.emptyTitle')}</h2>
          <p>{musical ? t('musical.disabledDesc') : t('musical.emptyDesc')}</p>
          <button type="button" className="btn btn-primary" onClick={handleEnable}>
            <Power size={16} />
            <span>{t('musical.enable')}</span>
          </button>
        </div>
      ) : (
        <div className="musical-studio__grid">
          <section className="musical-panel musical-panel--acts" aria-label={t('musical.acts')}>
            <div className="musical-panel__header">
              <div className="musical-panel__title">
                <Layers size={17} />
                <h2>{t('musical.acts')}</h2>
                <span className="musical-count-badge">{acts.length}</span>
              </div>
            </div>
            <form className="musical-inline-form" onSubmit={handleAddAct}>
              <input
                className="musical-input"
                value={newActTitle}
                onChange={event => setNewActTitle(event.target.value)}
                placeholder={t('musical.actPlaceholder')}
                aria-label={t('musical.actPlaceholder')}
              />
              <button
                type="submit"
                className="btn btn-sm btn-primary"
                disabled={!newActTitle.trim()}
              >
                <Plus size={14} />
                <span>{t('musical.addAct')}</span>
              </button>
            </form>
            <div className="musical-panel__content musical-act-list">
              {acts.length === 0 ? (
                <p className="musical-panel__empty">{t('musical.noActs')}</p>
              ) : acts.map((act, index) => {
                const sceneCount = musical.scenes.filter(scene => scene.actId === act.id).length;
                const numberCount = numbers.filter(number => {
                  const scene = number.sceneId ? sceneById.get(number.sceneId) : undefined;
                  return scene?.actId === act.id;
                }).length;
                return (
                  <article className="musical-act-card" key={act.id} data-testid={`musical-act-${act.id}`}>
                    <div className="musical-card__row">
                      <input
                        className="musical-title-input"
                        value={act.title}
                        aria-label={`${t('musical.actNameLabel')} ${index + 1}`}
                        onChange={event => commit(updateMusicalAct(musical, act.id, {
                          title: event.target.value,
                        }))}
                      />
                      <button
                        type="button"
                        className="musical-icon-button musical-icon-button--danger"
                        aria-label={`${t('common.delete')} ${act.title}`}
                        title={t('common.delete')}
                        onClick={() => {
                          if (window.confirm(t('musical.deleteActConfirm'))) {
                            commit(deleteMusicalAct(musical, act.id));
                          }
                        }}
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                    <div className="musical-card__meta">
                      <span>{t(sceneCount === 1 ? 'musical.sceneCountSingle' : 'musical.sceneCount', { count: sceneCount })}</span>
                      <span>{t(numberCount === 1 ? 'musical.numberCountSingle' : 'musical.numberCount', { count: numberCount })}</span>
                    </div>
                  </article>
                );
              })}
            </div>
          </section>

          <section className="musical-panel musical-panel--scenes" aria-label={t('musical.scenes')}>
            <div className="musical-panel__header">
              <div className="musical-panel__title">
                <FileText size={17} />
                <h2>{t('musical.scenes')}</h2>
                <span className="musical-count-badge">{chapters.length}</span>
              </div>
            </div>
            <div className="musical-panel__content musical-scene-list">
              {chapters.length === 0 ? (
                <p className="musical-panel__empty">{t('musical.noScenes')}</p>
              ) : chapters.map((chapter, index) => {
                const scene = sceneById.get(chapter.id);
                return (
                  <article className="musical-scene-card" key={chapter.id} data-testid={`musical-scene-${chapter.id}`}>
                    <span className="musical-scene-card__index">{index + 1}</span>
                    <div className="musical-scene-card__copy">
                      <strong>{chapter.title}</strong>
                      <span>{t('musical.words', { count: chapter.wordCount || 0 })}</span>
                    </div>
                    <select
                      className="musical-select"
                      aria-label={t('musical.sceneActLabel', { scene: chapter.title })}
                      value={scene?.actId || ''}
                      onChange={event => commit(assignMusicalScene(
                        musical,
                        chapter.id,
                        event.target.value || null
                      ))}
                    >
                      <option value="">{t('musical.unassigned')}</option>
                      {acts.map(act => (
                        <option key={act.id} value={act.id}>{act.title}</option>
                      ))}
                    </select>
                    <button
                      type="button"
                      className="musical-icon-button"
                      aria-label={`${t('musical.editScene')}: ${chapter.title}`}
                      title={t('musical.editScene')}
                      onClick={() => {
                        setActiveChapterId(chapter.id);
                        setViewMode('editor');
                      }}
                    >
                      <Edit3 size={15} />
                    </button>
                  </article>
                );
              })}
            </div>
          </section>

          <section className="musical-panel musical-panel--numbers" aria-label={t('musical.numbers')}>
            <div className="musical-panel__header">
              <div className="musical-panel__title">
                <ListOrdered size={17} />
                <h2>{t('musical.numbers')}</h2>
                <span className="musical-count-badge">{numbers.length}</span>
              </div>
            </div>
            <form className="musical-number-form" onSubmit={handleAddNumber}>
              <input
                className="musical-input"
                value={newNumberTitle}
                onChange={event => setNewNumberTitle(event.target.value)}
                placeholder={t('musical.numberPlaceholder')}
                aria-label={t('musical.numberPlaceholder')}
              />
              <select
                className="musical-select"
                aria-label={t('musical.numberSceneLabel', { number: t('musical.numbers') })}
                value={newNumberSceneId}
                onChange={event => setNewNumberSceneId(event.target.value)}
              >
                <option value="">{t('musical.unassigned')}</option>
                {chapters.map(chapter => (
                  <option key={chapter.id} value={chapter.id}>{chapter.title}</option>
                ))}
              </select>
              <button
                type="submit"
                className="btn btn-sm btn-primary"
                disabled={!newNumberTitle.trim()}
              >
                <Plus size={14} />
                <span>{t('musical.addNumber')}</span>
              </button>
            </form>
            <div className="musical-panel__content musical-number-list">
              {numbers.length === 0 ? (
                <p className="musical-panel__empty">{t('musical.noNumbers')}</p>
              ) : numbers.map((number, index) => {
                const scene = number.sceneId ? sceneById.get(number.sceneId) : undefined;
                const act = scene?.actId ? actById.get(scene.actId) : undefined;
                return (
                  <article className="musical-number-card" key={number.id} data-testid={`musical-number-${number.id}`}>
                    <div className="musical-card__row">
                      <Music2 size={16} className="musical-number-card__icon" />
                      <input
                        className="musical-title-input"
                        value={number.title}
                        aria-label={`${t('musical.numberTitleLabel')} ${index + 1}`}
                        onChange={event => commit(updateMusicalNumber(musical, number.id, {
                          title: event.target.value,
                        }))}
                      />
                      <button
                        type="button"
                        className="musical-lyrics-toggle"
                        aria-label={t('musical.lyrics')}
                        aria-expanded={expandedNumberId === number.id}
                        title={t('musical.lyrics')}
                        onClick={() => setExpandedNumberId(
                          expandedNumberId === number.id ? null : number.id
                        )}
                      >
                        <FileText size={15} />
                        <span className="musical-count-badge">{number.lyrics.length}</span>
                      </button>
                      <button
                        type="button"
                        className="musical-lyrics-toggle"
                        aria-label={t('musical.cast')}
                        aria-expanded={expandedCastNumberId === number.id}
                        title={t('musical.cast')}
                        onClick={() => setExpandedCastNumberId(
                          expandedCastNumberId === number.id ? null : number.id
                        )}
                      >
                        <Users size={15} />
                        <span className="musical-count-badge">{number.cast.length}</span>
                      </button>
                      <button
                        type="button"
                        className="musical-icon-button musical-icon-button--danger"
                        aria-label={`${t('common.delete')} ${number.title}`}
                        title={t('common.delete')}
                        onClick={() => {
                          if (window.confirm(t('musical.deleteNumberConfirm'))) {
                            commit(deleteMusicalNumber(musical, number.id));
                          }
                        }}
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                    <div className="musical-number-card__links">
                      <select
                        className="musical-select"
                        aria-label={t('musical.numberSceneLabel', { number: number.title })}
                        value={number.sceneId || ''}
                        onChange={event => commit(updateMusicalNumber(musical, number.id, {
                          sceneId: event.target.value || null,
                        }))}
                      >
                        <option value="">{t('musical.unassigned')}</option>
                        {chapters.map(chapter => (
                          <option key={chapter.id} value={chapter.id}>{chapter.title}</option>
                        ))}
                      </select>
                      <select
                        className="musical-select"
                        aria-label={t('musical.numberType')}
                        value={number.type || ''}
                        onChange={event => commit(updateMusicalNumber(musical, number.id, {
                          type: (event.target.value || null) as MusicalNumberType | null,
                        }))}
                      >
                        <option value="">{t('musical.untyped')}</option>
                        <option value="opening">{t('musical.typeOpening')}</option>
                        <option value="solo">{t('musical.typeSolo')}</option>
                        <option value="duet">{t('musical.typeDuet')}</option>
                        <option value="ensemble">{t('musical.typeEnsemble')}</option>
                        <option value="reprise">{t('musical.typeReprise')}</option>
                        <option value="finale">{t('musical.typeFinale')}</option>
                      </select>
                      <span className="musical-act-badge">{act?.title || t('musical.unassigned')}</span>
                    </div>
                    {expandedNumberId === number.id && (
                      <div className="musical-lyrics-editor" data-testid={`musical-lyrics-${number.id}`}>
                        <div className="musical-lyrics-editor__header">
                          <span className="musical-lyrics-editor__title">{t('musical.lyrics')}</span>
                          <div className="musical-add-section-form">
                            <select
                              className="musical-select"
                              value={newSectionType}
                              aria-label={t('musical.sectionType')}
                              onChange={event => setNewSectionType(event.target.value as LyricSectionType)}
                            >
                              <option value="verse">{t('musical.verse')}</option>
                              <option value="chorus">{t('musical.chorus')}</option>
                              <option value="bridge">{t('musical.bridge')}</option>
                            </select>
                            <button
                              type="button"
                              className="btn btn-sm btn-primary"
                              onClick={() => handleAddSection(number.id)}
                            >
                              <Plus size={14} />
                              <span>{t('musical.addSection')}</span>
                            </button>
                          </div>
                        </div>
                        {number.lyrics.length === 0 ? (
                          <p className="musical-panel__empty">{t('musical.noSections')}</p>
                        ) : (
                          [...number.lyrics]
                            .sort((a, b) => a.order - b.order)
                            .map((section, sectionIndex) => {
                              const linkedEntry = section.chorusRefId
                                ? chorusLibrary.find(entry => entry.id === section.chorusRefId)
                                : undefined;
                              const isLinked = Boolean(section.chorusRefId && linkedEntry);
                              const hasOverride = isLinked && section.overrideText !== null;
                              const effectiveText = resolveLyricSectionText(musical, section);
                              return (
                                <div
                                  className="musical-lyric-section"
                                  key={section.id}
                                  data-testid={`musical-section-${section.id}`}
                                >
                                  <div className="musical-lyric-section__row">
                                    <span className={`musical-type-badge musical-type-badge--${section.type}`}>
                                      {sectionTypeLabel(section.type)}
                                    </span>
                                    <select
                                      className="musical-select"
                                      value={section.type}
                                      aria-label={t('musical.sectionType')}
                                      onChange={event => commit(updateLyricSection(
                                        musical,
                                        number.id,
                                        section.id,
                                        { type: event.target.value as LyricSectionType }
                                      ))}
                                    >
                                      <option value="verse">{t('musical.verse')}</option>
                                      <option value="chorus">{t('musical.chorus')}</option>
                                      <option value="bridge">{t('musical.bridge')}</option>
                                    </select>
                                    <button
                                      type="button"
                                      className="musical-icon-button"
                                      aria-label={t('musical.moveSectionUp')}
                                      title={t('musical.moveSectionUp')}
                                      onClick={() => commit(moveLyricSection(musical, number.id, section.id, 'up'))}
                                    >
                                      <ArrowUp size={14} />
                                    </button>
                                    <button
                                      type="button"
                                      className="musical-icon-button"
                                      aria-label={t('musical.moveSectionDown')}
                                      title={t('musical.moveSectionDown')}
                                      onClick={() => commit(moveLyricSection(musical, number.id, section.id, 'down'))}
                                    >
                                      <ArrowDown size={14} />
                                    </button>
                                    <button
                                      type="button"
                                      className="musical-icon-button musical-icon-button--danger"
                                      aria-label={t('common.delete')}
                                      title={t('common.delete')}
                                      onClick={() => {
                                        if (window.confirm(t('musical.deleteSectionConfirm'))) {
                                          commit(deleteLyricSection(musical, number.id, section.id));
                                        }
                                      }}
                                    >
                                      <Trash2 size={14} />
                                    </button>
                                  </div>
                                  <textarea
                                    className="musical-textarea"
                                    value={effectiveText}
                                    aria-label={`${t('musical.lyrics')} ${sectionIndex + 1}`}
                                    onChange={event => {
                                      if (isLinked) {
                                        commit(setLyricSectionOverride(
                                          musical,
                                          number.id,
                                          section.id,
                                          event.target.value
                                        ));
                                      } else {
                                        commit(updateLyricSection(musical, number.id, section.id, {
                                          text: event.target.value,
                                        }));
                                      }
                                    }}
                                  />
                                  <div className="musical-section-meta">
                                    <span
                                      className="musical-syllable-count"
                                      title={t('musical.syllablesHint')}
                                    >
                                      {syllableSummary(effectiveText)}
                                    </span>
                                    <button
                                      type="button"
                                      className="btn btn-sm btn-ghost musical-section-cast-button"
                                      aria-label={t('musical.sectionCast')}
                                      aria-expanded={expandedSectionCastId === section.id}
                                      onClick={() => setExpandedSectionCastId(
                                        expandedSectionCastId === section.id ? null : section.id
                                      )}
                                    >
                                      <Users size={13} />
                                      <span>{t('musical.sectionCast')}</span>
                                      {section.cast.length > 0 && (
                                        <span className="musical-count-badge">{section.cast.length}</span>
                                      )}
                                    </button>
                                    {section.cast.length > 0 && (
                                      <span className="musical-section-cast-names">
                                        {section.cast
                                          .map(id => characterById.get(id)?.name || id)
                                          .join(', ')}
                                      </span>
                                    )}
                                  </div>
                                  {section.audio ? (
                                    <div className="musical-section-meta">
                                      <button
                                        type="button"
                                        className="btn btn-sm btn-ghost musical-section-cast-button"
                                        aria-label={playingSectionId === section.id ? t('musical.audioPause') : t('musical.audioPlay')}
                                        title={section.audio.name}
                                        onClick={() => toggleSectionAudio(section)}
                                      >
                                        {playingSectionId === section.id ? <Pause size={13} /> : <Play size={13} />}
                                        <span className="musical-audio-name">{section.audio.name}</span>
                                      </button>
                                      <button
                                        type="button"
                                        className="musical-icon-button musical-icon-button--danger"
                                        aria-label={t('musical.audioRemove')}
                                        title={t('musical.audioRemove')}
                                        onClick={() => {
                                          if (playingSectionId === section.id) {
                                            audioRef.current?.pause();
                                            setPlayingSectionId(null);
                                          }
                                          commit(setSectionAudio(musical, number.id, section.id, null));
                                        }}
                                      >
                                        <X size={13} />
                                      </button>
                                    </div>
                                  ) : (
                                    <div className="musical-section-meta">
                                      <label
                                        className="btn btn-sm btn-ghost musical-section-cast-button"
                                        title={t('musical.audioAttach')}
                                      >
                                        <Paperclip size={13} />
                                        <span>{t('musical.audioAttach')}</span>
                                        <input
                                          type="file"
                                          accept="audio/*"
                                          style={{ display: 'none' }}
                                          data-testid={`audio-input-${section.id}`}
                                          onChange={event => handleAudioFile(event, number.id, section.id)}
                                        />
                                      </label>
                                    </div>
                                  )}
                                  {expandedSectionCastId === section.id && (
                                    <div className="musical-section-cast-panel">
                                      <p className="musical-inherit-note">{t('musical.sectionCastHint')}</p>
                                      <div className="musical-section-cast-options">
                                        {characters.map(character => {
                                          const checked = section.cast.includes(character.id);
                                          return (
                                            <label
                                              className="musical-section-cast-option"
                                              key={character.id}
                                            >
                                              <input
                                                type="checkbox"
                                                checked={checked}
                                                onChange={() => {
                                                  const next = checked
                                                    ? section.cast.filter(id => id !== character.id)
                                                    : [...section.cast, character.id];
                                                  commit(setSectionCast(
                                                    musical,
                                                    number.id,
                                                    section.id,
                                                    next
                                                  ));
                                                }}
                                              />
                                              <span>{character.name}</span>
                                            </label>
                                          );
                                        })}
                                      </div>
                                    </div>
                                  )}
                                  {section.type === 'chorus' && (
                                    <div className="musical-chorus-link-row">
                                      {isLinked ? (
                                        <>
                                          <span className="musical-linked-badge">
                                            <Link2 size={12} />
                                            {t('musical.linkedTo', { title: linkedEntry?.title || '' })}
                                          </span>
                                          {hasOverride && (
                                            <>
                                              <span className="musical-override-badge">
                                                {t('musical.overrideActive')}
                                              </span>
                                              <button
                                                type="button"
                                                className="btn btn-sm btn-ghost"
                                                onClick={() => commit(setLyricSectionOverride(
                                                  musical,
                                                  number.id,
                                                  section.id,
                                                  null
                                                ))}
                                              >
                                                {t('musical.restoreLibraryText')}
                                              </button>
                                            </>
                                          )}
                                          <button
                                            type="button"
                                            className="btn btn-sm btn-ghost"
                                            onClick={() => commit(unlinkLyricSectionFromChorus(
                                              musical,
                                              number.id,
                                              section.id
                                            ))}
                                          >
                                            <Unlink size={13} />
                                            <span>{t('musical.unlinkChorus')}</span>
                                          </button>
                                        </>
                                      ) : (
                                        <select
                                          className="musical-select"
                                          value=""
                                          aria-label={t('musical.linkToChorus')}
                                          onChange={event => {
                                            if (event.target.value) {
                                              commit(linkLyricSectionToChorus(
                                                musical,
                                                number.id,
                                                section.id,
                                                event.target.value
                                              ));
                                            }
                                          }}
                                        >
                                          <option value="">{t('musical.linkToChorus')}</option>
                                          {chorusLibrary.map(entry => (
                                            <option key={entry.id} value={entry.id}>{entry.title}</option>
                                          ))}
                                        </select>
                                      )}
                                    </div>
                                  )}
                                  {isLinked && !hasOverride && (
                                    <p className="musical-inherit-note">{t('musical.inheritsNote')}</p>
                                  )}
                                </div>
                              );
                            })
                        )}
                      </div>
                    )}
                    {expandedCastNumberId === number.id && (
                      <div className="musical-lyrics-editor musical-cast-editor" data-testid={`musical-cast-${number.id}`}>
                        <div className="musical-lyrics-editor__header">
                          <span className="musical-lyrics-editor__title">{t('musical.cast')}</span>
                          <div className="musical-add-section-form">
                            <select
                              className="musical-select"
                              value={newCastCharacterId}
                              aria-label={t('musical.selectCharacter')}
                              onChange={event => setNewCastCharacterId(event.target.value)}
                            >
                              <option value="">{t('musical.selectCharacter')}</option>
                              {characters
                                .filter(character => !number.cast.some(member => member.characterId === character.id))
                                .map(character => (
                                  <option key={character.id} value={character.id}>{character.name}</option>
                                ))}
                            </select>
                            <button
                              type="button"
                              className="btn btn-sm btn-primary"
                              disabled={!newCastCharacterId}
                              onClick={() => handleAddCastMember(number.id)}
                            >
                              <Plus size={14} />
                              <span>{t('musical.addCastMember')}</span>
                            </button>
                          </div>
                        </div>
                        {characters.length === 0 ? (
                          <p className="musical-panel__empty">{t('musical.noCharacters')}</p>
                        ) : number.cast.length === 0 ? (
                          <p className="musical-panel__empty">{t('musical.noCast')}</p>
                        ) : (
                          number.cast.map(member => {
                            const character = characterById.get(member.characterId);
                            return (
                              <div
                                className="musical-lyric-section musical-cast-member"
                                key={member.characterId}
                                data-testid={`musical-cast-member-${member.characterId}`}
                              >
                                <div className="musical-lyric-section__row">
                                  <strong className="musical-cast-member__name">
                                    {character?.name || member.characterId}
                                  </strong>
                                  <button
                                    type="button"
                                    className="musical-icon-button musical-icon-button--danger"
                                    aria-label={t('common.delete')}
                                    title={t('common.delete')}
                                    onClick={() => {
                                      if (window.confirm(t('musical.removeCastMemberConfirm'))) {
                                        commit(removeCastMember(musical, number.id, member.characterId));
                                      }
                                    }}
                                  >
                                    <Trash2 size={14} />
                                  </button>
                                </div>
                                <input
                                  className="musical-input"
                                  value={member.vocalRange || ''}
                                  placeholder={t('musical.vocalRangePlaceholder')}
                                  aria-label={t('musical.vocalRangePlaceholder')}
                                  onChange={event => commit(updateCastMember(musical, number.id, member.characterId, {
                                    vocalRange: event.target.value || null,
                                  }))}
                                />
                                <input
                                  className="musical-input"
                                  value={member.notes || ''}
                                  placeholder={t('musical.castingNotesPlaceholder')}
                                  aria-label={t('musical.castingNotesPlaceholder')}
                                  onChange={event => commit(updateCastMember(musical, number.id, member.characterId, {
                                    notes: event.target.value || null,
                                  }))}
                                />
                              </div>
                            );
                          })
                        )}
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          </section>
        </div>
      )}

      {isEnabled && musical && (
        <div className="musical-studio__lower">
          <section className="musical-panel musical-cues-panel" aria-label={t('musical.cues')}>
            <div className="musical-panel__header">
              <div className="musical-panel__title">
                <GanttChart size={17} />
                <h2>{t('musical.cues')}</h2>
                <span className="musical-count-badge">{cues.length}</span>
              </div>
              <div className="musical-view-toggle" role="group" aria-label={t('musical.cueView')}>
                <button
                  type="button"
                  className={cueView === 'list' ? 'active' : ''}
                  aria-pressed={cueView === 'list'}
                  title={t('musical.listView')}
                  aria-label={t('musical.listView')}
                  onClick={() => setCueView('list')}
                >
                  <List size={14} />
                </button>
                <button
                  type="button"
                  className={cueView === 'timeline' ? 'active' : ''}
                  aria-pressed={cueView === 'timeline'}
                  title={t('musical.timelineView')}
                  aria-label={t('musical.timelineView')}
                  onClick={() => setCueView('timeline')}
                >
                  <GanttChart size={14} />
                </button>
              </div>
            </div>
            <form className="musical-cue-form" onSubmit={handleAddCue}>
              <select
                className="musical-select"
                value={newCueSceneId}
                aria-label={t('musical.cueSceneLabel')}
                onChange={event => setNewCueSceneId(event.target.value)}
              >
                <option value="">{t('musical.unassigned')}</option>
                {chapters.map(chapter => (
                  <option key={chapter.id} value={chapter.id}>
                    {chapter.title}
                  </option>
                ))}
              </select>
              <select
                className="musical-select"
                value={newCueCategory}
                aria-label={t('musical.cueCategory')}
                onChange={event => setNewCueCategory(event.target.value as MusicalCueCategory)}
              >
                <option value="music">{t('musical.categoryMusic')}</option>
                <option value="choreography">{t('musical.categoryChoreography')}</option>
                <option value="lighting">{t('musical.categoryLighting')}</option>
                <option value="sound">{t('musical.categorySound')}</option>
                <option value="transition">{t('musical.categoryTransition')}</option>
              </select>
              <input
                className="musical-input"
                value={newCueDescription}
                placeholder={t('musical.cueDescriptionPlaceholder')}
                aria-label={t('musical.cueDescriptionPlaceholder')}
                onChange={event => setNewCueDescription(event.target.value)}
              />
              <input
                className="musical-input musical-cue-time-input"
                value={newCueTime}
                placeholder={t('musical.cueTimePlaceholder')}
                aria-label={t('musical.cueTimePlaceholder')}
                onChange={event => setNewCueTime(event.target.value)}
              />
              <button
                type="submit"
                className="btn btn-sm btn-primary"
                disabled={!newCueDescription.trim()}
              >
                <Plus size={14} />
                <span>{t('musical.addCue')}</span>
              </button>
            </form>
            {cueView === 'list' ? (
              <div className="musical-panel__content musical-cue-list">
                {cues.length === 0 ? (
                  <p className="musical-panel__empty">{t('musical.noCues')}</p>
                ) : (
                  <>
                    {chapters.map(chapter => {
                      const sceneCues = cuesByScene.get(chapter.id) || [];
                      if (sceneCues.length === 0) return null;
                      return (
                        <div className="musical-cue-group" key={chapter.id}>
                          <h3 className="musical-cue-group__title">{chapter.title}</h3>
                          {sceneCues.map(cue => renderCueRow(musical, cue))}
                        </div>
                      );
                    })}
                    {(cuesByScene.get(null) || []).length > 0 && (
                      <div className="musical-cue-group">
                        <h3 className="musical-cue-group__title">{t('musical.unassigned')}</h3>
                        {(cuesByScene.get(null) || []).map(cue => renderCueRow(musical, cue))}
                      </div>
                    )}
                  </>
                )}
              </div>
            ) : (
              <div className="musical-panel__content musical-timeline">
                <p className="musical-inherit-note">{t('musical.timelineHint')}</p>
                {cues.length === 0 ? (
                  <p className="musical-panel__empty">{t('musical.noCues')}</p>
                ) : (
                  <div className="musical-timeline__flow">
                    {chapters.map(chapter => {
                      const scene = sceneById.get(chapter.id);
                      const act = scene?.actId ? actById.get(scene.actId) : undefined;
                      const sceneCues = cuesByScene.get(chapter.id) || [];
                      return (
                        <div className="musical-timeline__scene" key={chapter.id}>
                          <div className="musical-timeline__node">
                            <span className="musical-timeline__dot" />
                            <div className="musical-timeline__scene-label">
                              <strong>{chapter.title}</strong>
                              <span className="musical-act-badge">
                                {act ? act.title : t('musical.unassigned')}
                              </span>
                            </div>
                          </div>
                          {sceneCues.length > 0 && (
                            <div className="musical-timeline__cues">
                              {sceneCues.map(cue => (
                                <span
                                  className={`musical-cue-chip musical-cue-chip--${cue.category || 'none'}`}
                                  key={cue.id}
                                >
                                  {cue.time && <em>{cue.time}</em>}
                                  {cue.description}
                                </span>
                              ))}
                            </div>
                          )}
                        </div>
                      );
                    })}
                    {(cuesByScene.get(null) || []).length > 0 && (
                      <div className="musical-timeline__scene">
                        <div className="musical-timeline__node">
                          <span className="musical-timeline__dot" />
                          <div className="musical-timeline__scene-label">
                            <strong>{t('musical.unassigned')}</strong>
                          </div>
                        </div>
                        <div className="musical-timeline__cues">
                          {(cuesByScene.get(null) || []).map(cue => (
                            <span
                              className={`musical-cue-chip musical-cue-chip--${cue.category || 'none'}`}
                              key={cue.id}
                            >
                              {cue.time && <em>{cue.time}</em>}
                              {cue.description}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </section>
          <section className="musical-panel musical-library-panel" aria-label={t('musical.chorusLibrary')}>
            <div className="musical-panel__header">
              <div className="musical-panel__title">
                <Library size={17} />
                <h2>{t('musical.chorusLibrary')}</h2>
                <span className="musical-count-badge">{chorusLibrary.length}</span>
              </div>
            </div>
            <form className="musical-inline-form" onSubmit={handleAddChorus}>
              <input
                className="musical-input"
                value={newChorusTitle}
                onChange={event => setNewChorusTitle(event.target.value)}
                placeholder={t('musical.chorusTitlePlaceholder')}
                aria-label={t('musical.chorusTitlePlaceholder')}
              />
              <input
                className="musical-input"
                value={newChorusText}
                onChange={event => setNewChorusText(event.target.value)}
                placeholder={t('musical.chorusTextPlaceholder')}
                aria-label={t('musical.chorusTextPlaceholder')}
              />
              <button
                type="submit"
                className="btn btn-sm btn-primary"
                disabled={!newChorusTitle.trim()}
              >
                <Plus size={14} />
                <span>{t('musical.addChorus')}</span>
              </button>
            </form>
            <div className="musical-panel__content">
              {chorusLibrary.length === 0 ? (
                <p className="musical-panel__empty">{t('musical.noChoruses')}</p>
              ) : (
                <div className="musical-library-list">
                  {chorusLibrary.map(entry => {
                    const usageCount = chorusUsageById.get(entry.id) || 0;
                    return (
                      <article className="musical-chorus-card" key={entry.id} data-testid={`musical-chorus-${entry.id}`}>
                        <div className="musical-card__row">
                          <input
                            className="musical-title-input"
                            value={entry.title}
                            aria-label={t('musical.chorusTitleLabel')}
                            onChange={event => commit(updateChorusLibraryEntry(musical, entry.id, {
                              title: event.target.value,
                            }))}
                          />
                          <button
                            type="button"
                            className="musical-icon-button musical-icon-button--danger"
                            aria-label={`${t('common.delete')} ${entry.title}`}
                            title={t('common.delete')}
                            onClick={() => {
                              if (window.confirm(t('musical.deleteChorusConfirm'))) {
                                commit(deleteChorusLibraryEntry(musical, entry.id));
                              }
                            }}
                          >
                            <Trash2 size={15} />
                          </button>
                        </div>
                        <textarea
                          className="musical-textarea"
                          value={entry.text}
                          aria-label={t('musical.chorusTextLabel')}
                          onChange={event => commit(updateChorusLibraryEntry(musical, entry.id, {
                            text: event.target.value,
                          }))}
                        />
                        <div className="musical-chorus-card__meta">
                          {t(
                            usageCount === 1 ? 'musical.usedInSectionsSingle' : 'musical.usedInSections',
                            { count: usageCount }
                          )}
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </div>
          </section>
        </div>
      )}
    </div>
  );
};
