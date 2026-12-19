import React, { useMemo, useRef, useState } from 'react';
import { Edit2, EyeOff, Plus, Search, Upload } from 'lucide-react';
import type {
  Bible,
  BibleVerse,
  Hymn,
  HymnImportItem,
  HymnSlide,
  LowerThird,
  Scene,
} from '@el-shaddai/database';
import type { DisplayInfo, ProjectorPayload } from '../types/ipc';
import { BrandIcon, BrandLogo } from './BrandIcon';

interface SimplifiedModeProps {
  scenes: Scene[];
  activeSceneId: number | null;
  onSelectScene: (scene: Scene) => void;
  bibles: Bible[];
  selectedBibleId: number | undefined;
  onSelectBibleId: (id: number) => void;
  verses: BibleVerse[];
  hymns: Hymn[];
  lowerThirds: LowerThird[];
  activeLowerThirdId: number | null;
  onToggleLowerThird: (lt: LowerThird) => void;
  onOpenCreateLowerThird: () => void;
  onOpenEditLowerThird: (lt: LowerThird) => void;
  displays: DisplayInfo[];
  targetDisplayId: number | undefined;
  onSelectTargetDisplay: (id: number) => void;
  isProjectorOpen: boolean;
  onToggleProjector: () => void;
  projectorPayload: ProjectorPayload;
  onProjectPayload: (payload: ProjectorPayload) => void;
  onSearchBible: (query: string) => void;
  onSearchHymns: (query: string) => void;
  onImportHymns: (items: HymnImportItem[]) => Promise<number>;
}

export const SimplifiedMode: React.FC<SimplifiedModeProps> = ({
  scenes,
  activeSceneId,
  onSelectScene,
  bibles,
  selectedBibleId,
  onSelectBibleId,
  verses,
  hymns,
  lowerThirds,
  activeLowerThirdId,
  onToggleLowerThird,
  onOpenCreateLowerThird,
  onOpenEditLowerThird,
  displays,
  targetDisplayId,
  onSelectTargetDisplay,
  isProjectorOpen,
  onToggleProjector,
  projectorPayload,
  onProjectPayload,
  onSearchBible,
  onSearchHymns,
  onImportHymns,
}) => {
  const [contentTab, setContentTab] = useState<'bible' | 'hymns'>('bible');
  const [query, setQuery] = useState('');
  const [selectedVerse, setSelectedVerse] = useState<BibleVerse | null>(verses[0] ?? null);
  const [selectedHymn, setSelectedHymn] = useState<Hymn | null>(hymns[0] ?? null);
  const [selectedSlideIndex, setSelectedSlideIndex] = useState(0);
  const [importStatus, setImportStatus] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const activeScene = useMemo(
    () => scenes.find((s) => s.id === activeSceneId) ?? scenes[0] ?? null,
    [scenes, activeSceneId]
  );

  const activeLt = useMemo(
    () => lowerThirds.find((lt) => lt.id === activeLowerThirdId) ?? null,
    [lowerThirds, activeLowerThirdId]
  );

  const parsedSlides: HymnSlide[] = useMemo(() => {
    if (!selectedHymn) return [];
    try {
      return JSON.parse(selectedHymn.slides_json) as HymnSlide[];
    } catch {
      return [];
    }
  }, [selectedHymn]);

  const handleSearchChange = (value: string) => {
    setQuery(value);
    if (contentTab === 'bible') {
      onSearchBible(value);
    } else {
      onSearchHymns(value);
    }
  };

  const projectVerse = (verse: BibleVerse) => {
    setSelectedVerse(verse);
    onProjectPayload({
      kind: 'verse',
      lines: [verse.text],
      reference: `${verse.book_name} ${verse.chapter}:${verse.verse}`,
      lowerThird: activeLt
        ? { title: activeLt.title, subtitle: activeLt.subtitle, theme: activeLt.theme }
        : null,
    });
  };

  const projectHymnSlide = (hymn: Hymn, slideIdx: number) => {
    setSelectedHymn(hymn);
    setSelectedSlideIndex(slideIdx);
    let slides: HymnSlide[] = [];
    try {
      slides = JSON.parse(hymn.slides_json) as HymnSlide[];
    } catch {
      slides = [];
    }
    const slide = slides[slideIdx] ?? slides[0];
    if (!slide) return;
    onProjectPayload({
      kind: 'hymn',
      title: hymn.number ? `Himno #${hymn.number} — ${hymn.title}` : hymn.title,
      subtitle: slide.label,
      lines: slide.lines,
      lowerThird: activeLt
        ? { title: activeLt.title, subtitle: activeLt.subtitle, theme: activeLt.theme }
        : null,
    });
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as HymnImportItem[];
      if (!Array.isArray(parsed)) {
        setImportStatus('El archivo JSON debe ser un arreglo de himnos.');
        return;
      }
      const count = await onImportHymns(parsed);
      setImportStatus(`Importados ${count} himnos correctamente.`);
    } catch {
      setImportStatus('Error al leer JSON de himnario.');
    } finally {
      e.target.value = '';
    }
  };

  return (
    <div className="grid h-full grid-cols-12 gap-5 p-5">
      {/* Left Column: Scenes + Lower Thirds Editor */}
      <div className="col-span-12 flex flex-col gap-5 lg:col-span-4">
        <section className="rounded-2xl border border-surface-gray/40 bg-slate-900/60 p-4">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="flex items-center gap-2 font-heading text-sm font-bold uppercase tracking-wider text-text-pure">
              <BrandIcon name="10-escenas" className="h-5 w-5" />
              Escenas del Culto
            </h2>
            <span className="text-xs text-slate-400">1 clic para cambiar</span>
          </div>
          <div className="grid grid-cols-2 gap-3">
            {scenes.map((scene) => {
              const isActive = scene.id === activeScene?.id;
              return (
                <button
                  key={scene.id}
                  type="button"
                  onClick={() => onSelectScene(scene)}
                  className={`flex flex-col items-start justify-between rounded-xl border p-3.5 text-left transition-all ${
                    isActive
                      ? 'border-accent-blue bg-accent-blue/20 shadow-glow-blue'
                      : 'border-surface-gray/40 bg-midnight/80 hover:border-accent-cyan/50'
                  }`}
                >
                  <span className="font-heading text-sm font-bold text-text-pure">
                    {scene.name}
                  </span>
                  <span className="mt-2 text-[11px] uppercase tracking-wider text-slate-400">
                    {isActive ? '● En Pantalla' : `${scene.transition_type} ${scene.transition_ms}ms`}
                  </span>
                </button>
              );
            })}
          </div>
        </section>

        <section className="flex flex-1 flex-col rounded-2xl border border-surface-gray/40 bg-slate-900/60 p-4">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="flex items-center gap-2 font-heading text-sm font-bold uppercase tracking-wider text-text-pure">
              <BrandIcon name="05-lower-thirds" className="h-5 w-5" />
              Lower Thirds
            </h2>
            <button
              type="button"
              onClick={onOpenCreateLowerThird}
              className="flex items-center gap-1 rounded-lg border border-accent-gold/50 bg-accent-gold/15 px-2.5 py-1 text-[11px] font-bold text-accent-gold hover:bg-accent-gold/25"
            >
              <Plus className="h-3.5 w-3.5" />
              Nuevo
            </button>
          </div>

          <div className="flex-1 space-y-2.5 overflow-y-auto pr-1">
            {lowerThirds.map((lt) => {
              const active = lt.id === activeLowerThirdId;
              return (
                <div
                  key={lt.id}
                  className={`flex items-center justify-between rounded-xl border px-3 py-2.5 transition-all ${
                    active
                      ? 'border-accent-gold bg-accent-gold/15 shadow-glow-gold'
                      : 'border-surface-gray/40 bg-midnight/80 hover:border-surface-gray'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => onToggleLowerThird(lt)}
                    className="flex-1 text-left"
                  >
                    <div className="text-sm font-semibold text-text-pure">{lt.title}</div>
                    {lt.subtitle && (
                      <div className="text-xs text-slate-400">{lt.subtitle}</div>
                    )}
                  </button>
                  <div className="ml-2 flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => onOpenEditLowerThird(lt)}
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-text-pure"
                      title="Editar Lower Third"
                    >
                      <Edit2 className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onToggleLowerThird(lt)}
                      className={`rounded-md px-2 py-1 text-[10px] font-bold uppercase ${
                        active
                          ? 'bg-accent-gold text-midnight'
                          : 'bg-surface-gray/40 text-slate-300'
                      }`}
                    >
                      {active ? 'Al Aire' : 'Mostrar'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      </div>

      {/* Center Column: Dual Output Preview & Independent Projector Controls */}
      <div className="col-span-12 flex flex-col gap-5 lg:col-span-4">
        <section className="rounded-2xl border border-surface-gray/40 bg-slate-900/60 p-4">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="flex items-center gap-2 font-heading text-sm font-bold uppercase tracking-wider text-text-pure">
              <BrandIcon name="02-proyector" className="h-5 w-5" />
              Salida Dual (Proyector + Stream)
            </h2>
            <span
              className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                isProjectorOpen
                  ? 'bg-accent-cyan/20 text-accent-cyan'
                  : 'bg-surface-gray/40 text-slate-300'
              }`}
            >
              {isProjectorOpen ? 'Proyector ON' : 'Proyector OFF'}
            </span>
          </div>

          <div className="relative aspect-video w-full overflow-hidden rounded-xl border border-accent-cyan/40 bg-gradient-to-br from-midnight via-slate-950 to-midnight p-5">
            {projectorPayload.kind === 'blank' ? (
              <div className="flex h-full items-center justify-center bg-black/90 text-xs uppercase tracking-widest text-slate-500">
                Pantalla en Negro
              </div>
            ) : projectorPayload.kind === 'logo' ? (
              <div className="flex h-full flex-col items-center justify-center gap-2 text-center">
                <BrandLogo variant="isotipo" className="h-16 w-16" />
                <div className="font-display text-sm font-bold text-text-pure">
                  {projectorPayload.title ?? 'El Shaddai Gran Visión'}
                </div>
              </div>
            ) : (
              <div className="flex h-full flex-col items-center justify-center text-center">
                {projectorPayload.title && (
                  <span className="mb-1 text-[11px] font-bold uppercase tracking-widest text-accent-gold">
                    {projectorPayload.title}
                    {projectorPayload.subtitle ? ` • ${projectorPayload.subtitle}` : ''}
                  </span>
                )}
                <p className="whitespace-pre-line font-heading text-sm font-semibold leading-relaxed text-text-pure">
                  {projectorPayload.lines?.join('\n') ?? ''}
                </p>
                {projectorPayload.reference && (
                  <span className="mt-2 font-heading text-xs font-bold uppercase tracking-widest text-accent-gold">
                    {projectorPayload.reference}
                  </span>
                )}
              </div>
            )}

            {activeLt && projectorPayload.kind !== 'blank' && (
              <div className="absolute bottom-2.5 left-2.5 right-2.5 rounded-lg border border-accent-gold/60 bg-midnight/90 px-3 py-1.5 backdrop-blur">
                <div className="font-display text-xs font-bold text-accent-gold">
                  {activeLt.title}
                </div>
                {activeLt.subtitle && (
                  <div className="text-[11px] text-slate-200">{activeLt.subtitle}</div>
                )}
              </div>
            )}
          </div>

          <div className="mt-3 grid grid-cols-3 gap-2">
            <button
              type="button"
              onClick={() =>
                onProjectPayload({
                  kind: 'logo',
                  title: 'El Shaddai Gran Visión',
                  subtitle: 'Bienvenidos a la Casa del Señor',
                  lowerThird: activeLt
                    ? { title: activeLt.title, subtitle: activeLt.subtitle, theme: activeLt.theme }
                    : null,
                })
              }
              className="rounded-xl border border-surface-gray/50 bg-midnight/80 py-2 text-xs font-semibold text-slate-200 hover:border-accent-gold"
            >
              Logo Templo
            </button>
            <button
              type="button"
              onClick={() => onProjectPayload({ kind: 'blank', lowerThird: null })}
              className="flex items-center justify-center gap-1 rounded-xl border border-surface-gray/50 bg-midnight/80 py-2 text-xs font-semibold text-slate-200 hover:border-red-400"
            >
              <EyeOff className="h-3.5 w-3.5" />
              Negro
            </button>
            <button
              type="button"
              onClick={onToggleProjector}
              className={`rounded-xl py-2 font-heading text-xs font-bold transition ${
                isProjectorOpen
                  ? 'bg-red-600/80 text-text-pure hover:bg-red-600'
                  : 'bg-accent-cyan text-midnight shadow-glow-cyan'
              }`}
            >
              {isProjectorOpen ? 'Cerrar Ventana' : 'Abrir Proyector'}
            </button>
          </div>
        </section>

        <section className="flex-1 rounded-2xl border border-surface-gray/40 bg-slate-900/60 p-4">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="font-heading text-sm font-bold uppercase tracking-wider text-text-pure">
              Pantalla de Proyección
            </h2>
            <span className="text-xs text-slate-400">Escena: {activeScene?.name ?? '—'}</span>
          </div>
          <div className="space-y-2">
            {displays.map((d) => {
              const selected = d.id === targetDisplayId;
              return (
                <button
                  key={d.id}
                  type="button"
                  onClick={() => onSelectTargetDisplay(d.id)}
                  className={`flex w-full items-center justify-between rounded-xl border px-3.5 py-2.5 text-left text-xs transition ${
                    selected
                      ? 'border-accent-cyan bg-accent-cyan/15'
                      : 'border-surface-gray/40 bg-midnight/80 hover:border-surface-gray'
                  }`}
                >
                  <div>
                    <div className="font-semibold text-text-pure">{d.label}</div>
                    <div className="text-slate-400">
                      {d.width}×{d.height} • Escala {d.scaleFactor}x
                    </div>
                  </div>
                  <span
                    className={`rounded-md px-2 py-0.5 text-[10px] font-bold uppercase ${
                      d.isPrimary
                        ? 'bg-accent-blue/20 text-accent-blue'
                        : 'bg-accent-cyan/20 text-accent-cyan'
                    }`}
                  >
                    {d.isPrimary ? 'Principal' : 'Proyector'}
                  </span>
                </button>
              );
            })}
          </div>
        </section>
      </div>

      {/* Right Column: Bible & Himnario Inspirado */}
      <div className="col-span-12 flex flex-col rounded-2xl border border-surface-gray/40 bg-slate-900/60 p-4 lg:col-span-4">
        <div className="mb-3 flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setContentTab('bible');
              setQuery('');
              onSearchBible('');
            }}
            className={`flex flex-1 items-center justify-center gap-2 rounded-xl py-2 font-heading text-xs font-bold transition-all ${
              contentTab === 'bible'
                ? 'bg-accent-gold text-midnight shadow-glow-gold'
                : 'bg-midnight/70 text-slate-300 hover:text-text-pure'
            }`}
          >
            <BrandIcon name="03-biblia" className="h-4 w-4" />
            Biblias
          </button>
          <button
            type="button"
            onClick={() => {
              setContentTab('hymns');
              setQuery('');
              onSearchHymns('');
            }}
            className={`flex flex-1 items-center justify-center gap-2 rounded-xl py-2 font-heading text-xs font-bold transition-all ${
              contentTab === 'hymns'
                ? 'bg-accent-gold text-midnight shadow-glow-gold'
                : 'bg-midnight/70 text-slate-300 hover:text-text-pure'
            }`}
          >
            <BrandIcon name="04-himnario" className="h-4 w-4" />
            Himnario AD
          </button>
        </div>

        {contentTab === 'bible' ? (
          <div className="mb-2.5 flex gap-2">
            <select
              value={selectedBibleId ?? ''}
              onChange={(e) => onSelectBibleId(Number(e.target.value))}
              className="rounded-xl border border-surface-gray/50 bg-midnight/90 px-2.5 py-2 text-xs font-semibold text-accent-gold focus:border-accent-cyan focus:outline-none"
            >
              {bibles.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.code}
                </option>
              ))}
            </select>
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <input
                type="text"
                value={query}
                onChange={(e) => handleSearchChange(e.target.value)}
                placeholder="Ej: Juan 3:16, Salmos 23, amor..."
                className="w-full rounded-xl border border-surface-gray/50 bg-midnight/90 py-2 pl-9 pr-3 text-sm text-text-pure placeholder:text-slate-500 focus:border-accent-cyan focus:outline-none"
              />
            </div>
          </div>
        ) : (
          <div className="mb-2.5 space-y-2">
            <div className="flex gap-2">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => handleSearchChange(e.target.value)}
                  placeholder="Número o título (ej. 15, Fidelidad)..."
                  className="w-full rounded-xl border border-surface-gray/50 bg-midnight/90 py-2 pl-9 pr-3 text-sm text-text-pure placeholder:text-slate-500 focus:border-accent-cyan focus:outline-none"
                />
              </div>
              <input
                ref={fileInputRef}
                type="file"
                accept=".json"
                onChange={handleImportFile}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="flex items-center gap-1 rounded-xl border border-surface-gray/50 bg-midnight/90 px-3 py-2 text-xs font-semibold text-slate-200 hover:border-accent-gold"
                title="Importar himnos desde JSON"
              >
                <Upload className="h-3.5 w-3.5 text-accent-gold" />
                JSON
              </button>
            </div>
            {importStatus && (
              <div className="rounded-lg bg-accent-blue/15 px-2.5 py-1 text-[11px] text-accent-cyan">
                {importStatus}
              </div>
            )}
          </div>
        )}

        <div className="flex-1 space-y-2 overflow-y-auto pr-1">
          {contentTab === 'bible'
            ? verses.map((v) => {
                const selected = selectedVerse?.id === v.id;
                return (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => projectVerse(v)}
                    className={`w-full rounded-xl border p-3 text-left transition-all ${
                      selected
                        ? 'border-accent-gold bg-accent-gold/10'
                        : 'border-surface-gray/40 bg-midnight/70 hover:border-surface-gray'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-heading text-xs font-bold text-accent-gold">
                        {v.book_name} {v.chapter}:{v.verse}
                      </span>
                      <span className="text-[10px] uppercase text-accent-cyan">Proyectar</span>
                    </div>
                    <p className="mt-1 line-clamp-2 text-xs text-slate-200">{v.text}</p>
                  </button>
                );
              })
            : hymns.map((h) => {
                const selected = selectedHymn?.id === h.id;
                return (
                  <div
                    key={h.id}
                    className={`rounded-xl border p-3 transition-all ${
                      selected
                        ? 'border-accent-gold bg-accent-gold/10'
                        : 'border-surface-gray/40 bg-midnight/70 hover:border-surface-gray'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => projectHymnSlide(h, 0)}
                      className="w-full text-left"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-heading text-xs font-bold text-accent-gold">
                          {h.number ? `#${h.number}` : 'Coro'} • {h.title}
                        </span>
                        {h.musical_key && (
                          <span className="rounded bg-surface-gray/40 px-1.5 py-0.5 text-[10px] text-slate-300">
                            {h.musical_key}
                          </span>
                        )}
                      </div>
                    </button>

                    {selected && parsedSlides.length > 0 && (
                      <div className="mt-2.5 flex flex-wrap gap-1.5 border-t border-surface-gray/30 pt-2">
                        {parsedSlides.map((slide, idx) => (
                          <button
                            key={idx}
                            type="button"
                            onClick={() => projectHymnSlide(h, idx)}
                            className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition ${
                              selectedSlideIndex === idx
                                ? 'bg-accent-cyan text-midnight'
                                : 'bg-midnight/90 text-slate-300 hover:text-text-pure'
                            }`}
                          >
                            {slide.label}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
        </div>
      </div>
    </div>
  );
};
