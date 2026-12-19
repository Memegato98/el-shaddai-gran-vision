import React from 'react';
import { Monitor, Sliders, Sparkles } from 'lucide-react';
import type { DisplayInfo, StudioMode } from '../types/ipc';
import { BrandIcon, BrandLogo } from './BrandIcon';

interface TopBarProps {
  mode: StudioMode;
  onModeChange: (mode: StudioMode) => void;
  isStreaming: boolean;
  onToggleStream: () => void;
  displays: DisplayInfo[];
  churchName: string;
  isElectron: boolean;
  isProjectorOpen: boolean;
  onToggleProjector: () => void;
  mobileCamCount: number;
  onOpenMobileCams: () => void;
  onOpenStreamTargets: () => void;
}

export const TopBar: React.FC<TopBarProps> = ({
  mode,
  onModeChange,
  isStreaming,
  onToggleStream,
  displays,
  churchName,
  isElectron,
  isProjectorOpen,
  onToggleProjector,
  mobileCamCount,
  onOpenMobileCams,
  onOpenStreamTargets,
}) => {
  const secondaryDisplays = displays.filter((d) => !d.isPrimary).length;

  return (
    <header className="flex h-16 shrink-0 items-center justify-between border-b border-surface-gray/40 bg-midnight/95 px-5 backdrop-blur">
      <div className="flex items-center gap-3.5">
        <BrandLogo variant="isotipo" className="h-10 w-10 drop-shadow-[0_0_12px_rgba(0,229,255,0.28)]" />
        <div>
          <div className="flex items-center gap-2">
            <h1 className="font-display text-base font-bold tracking-wide text-text-pure">
              EL SHADDAI GRAN VISIÓN
            </h1>
            <span className="rounded-full border border-accent-gold/40 bg-accent-gold/15 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-accent-gold">
              v1.0 • Fase 5
            </span>
          </div>
          <p className="text-xs text-slate-400">
            {churchName} • {isElectron ? 'IPC SQLite Conectado' : 'Vista Web Preview'}
          </p>
        </div>
      </div>

      {/* Mode Switcher */}
      <div className="flex items-center rounded-xl border border-surface-gray/50 bg-slate-900/80 p-1">
        <button
          type="button"
          onClick={() => onModeChange('simplified')}
          className={`flex items-center gap-2 rounded-lg px-3.5 py-1.5 font-heading text-xs font-semibold transition-all ${
            mode === 'simplified'
              ? 'bg-accent-blue text-text-pure shadow-glow-blue'
              : 'text-slate-300 hover:text-text-pure'
          }`}
        >
          <Sparkles className="h-3.5 w-3.5" />
          Modo Simplificado
        </button>
        <button
          type="button"
          onClick={() => onModeChange('technical')}
          className={`flex items-center gap-2 rounded-lg px-3.5 py-1.5 font-heading text-xs font-semibold transition-all ${
            mode === 'technical'
              ? 'bg-accent-cyan text-midnight shadow-glow-cyan'
              : 'text-slate-300 hover:text-text-pure'
          }`}
        >
          <Sliders className="h-3.5 w-3.5" />
          Modo Técnico
        </button>
      </div>

      {/* Right Status, Projector & Stream CTA */}
      <div className="flex items-center gap-2.5">
        <div
          className="hidden items-center gap-2 rounded-lg border border-surface-gray/50 bg-slate-900/70 px-3 py-1.5 text-xs xl:flex"
          title="Monitores detectados por Electron"
        >
          <Monitor className="h-4 w-4 text-accent-cyan" />
          <span className="text-slate-200">
            {displays.length} {displays.length === 1 ? 'Pantalla' : 'Pantallas'}
          </span>
          {secondaryDisplays > 0 && (
            <span className="rounded bg-accent-cyan/20 px-1.5 py-0.5 text-[10px] font-semibold text-accent-cyan">
              +{secondaryDisplays} Proyector
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={onOpenMobileCams}
          className="flex items-center gap-2 rounded-xl border border-surface-gray/60 bg-slate-900/80 px-3 py-2 font-heading text-xs font-bold text-slate-200 transition hover:border-accent-cyan/60"
        >
          <BrandIcon name="07-camara-ip" className="h-4 w-4" />
          <span>Cámaras QR</span>
          {mobileCamCount > 0 && (
            <span className="rounded-full bg-accent-cyan px-1.5 py-0.5 text-[10px] font-bold text-midnight">
              {mobileCamCount}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={onToggleProjector}
          className={`flex items-center gap-2 rounded-xl border px-3.5 py-2 font-heading text-xs font-bold transition-all ${
            isProjectorOpen
              ? 'border-accent-cyan bg-accent-cyan/20 text-accent-cyan shadow-glow-cyan'
              : 'border-surface-gray/60 bg-slate-900/80 text-slate-200 hover:border-accent-cyan/60'
          }`}
        >
          <BrandIcon name="02-proyector" className="h-4 w-4" />
          {isProjectorOpen ? 'Proyector Activo' : 'Abrir Proyector'}
        </button>

        <button
          type="button"
          onClick={onOpenStreamTargets}
          className="flex items-center gap-1.5 rounded-xl border border-surface-gray/60 bg-slate-900/80 px-3 py-2 font-heading text-xs font-bold text-slate-200 transition hover:border-accent-gold/60"
          title="Configurar destinos RTMP y FFmpeg"
        >
          <BrandIcon name="12-ajustes" className="h-4 w-4" />
          <span className="hidden lg:inline">RTMP</span>
        </button>

        <button
          type="button"
          onClick={onToggleStream}
          className={`flex items-center gap-2 rounded-xl px-4 py-2 font-heading text-xs font-bold uppercase tracking-wider transition-all ${
            isStreaming
              ? 'border border-red-400/60 bg-red-600 text-text-pure shadow-lg shadow-red-600/30'
              : 'bg-accent-blue text-text-pure shadow-glow-blue hover:bg-accent-blue/90'
          }`}
        >
          <BrandIcon name="01-transmision" className={`h-4 w-4 ${isStreaming ? 'animate-pulse' : ''}`} />
          {isStreaming ? 'En Vivo • Detener' : 'Iniciar Transmisión'}
        </button>
      </div>
    </header>
  );
};
