import React from 'react';
import { Monitor, Radio } from 'lucide-react';
import type { DisplayInfo } from '../types/ipc';
import { BrandIcon, BrandLogo } from './BrandIcon';

interface TopBarProps {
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
  onOpenSettings: () => void;
}

export const TopBar: React.FC<TopBarProps> = ({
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
  onOpenSettings,
}) => {
  const secondaryDisplays = displays.filter((d) => !d.isPrimary).length;

  return (
    <header className="flex h-11 shrink-0 items-center justify-between border-b border-surface-gray/40 bg-midnight/95 px-3.5 backdrop-blur">
      <div className="flex items-center gap-2.5">
        <BrandLogo
          variant="isotipo"
          className="h-7 w-7 drop-shadow-[0_0_10px_rgba(0,229,255,0.28)]"
        />
        <div className="flex items-center gap-2">
          <h1 className="font-display text-sm font-bold tracking-wide text-text-pure">
            EL SHADDAI GRAN VISIÓN
          </h1>
          <span className="hidden text-xs text-slate-400 sm:inline">
            • {churchName}
          </span>
        </div>
      </div>

      {/* Right Studio Controls */}
      <div className="flex items-center gap-2">
        <div
          className="hidden items-center gap-2 rounded-lg border border-surface-gray/50 bg-slate-900/70 px-2.5 py-1.5 text-xs xl:flex"
          title="Monitores detectados por Electron"
        >
          <Monitor className="h-3.5 w-3.5 text-accent-cyan" />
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
          className="flex items-center gap-1.5 rounded-xl border border-surface-gray/60 bg-slate-900/80 px-3 py-1.5 font-heading text-xs font-bold text-slate-200 transition hover:border-accent-cyan/60"
        >
          <BrandIcon name="07-camara-ip" className="h-4 w-4" />
          <span className="hidden md:inline">Cámaras QR</span>
          {mobileCamCount > 0 && (
            <span className="rounded-full bg-accent-cyan px-1.5 py-0.5 text-[10px] font-bold text-midnight">
              {mobileCamCount}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={onToggleProjector}
          className={`flex items-center gap-1.5 rounded-xl border px-3 py-1.5 font-heading text-xs font-bold transition-all ${
            isProjectorOpen
              ? 'border-accent-cyan bg-accent-cyan/20 text-accent-cyan shadow-glow-cyan'
              : 'border-surface-gray/60 bg-slate-900/80 text-slate-200 hover:border-accent-cyan/60'
          }`}
        >
          <BrandIcon name="02-proyector" className="h-4 w-4" />
          <span className="hidden md:inline">
            {isProjectorOpen ? 'Proyector ON' : 'Proyector'}
          </span>
        </button>

        <button
          type="button"
          onClick={onOpenStreamTargets}
          className="flex items-center gap-1.5 rounded-xl border border-surface-gray/60 bg-slate-900/80 px-3 py-1.5 font-heading text-xs font-bold text-slate-200 transition hover:border-accent-gold/60"
          title="Configurar destinos RTMP y FFmpeg"
        >
          <Radio className="h-4 w-4 text-accent-blue" />
          <span className="hidden sm:inline">RTMP</span>
        </button>

        <button
          type="button"
          onClick={onOpenSettings}
          className="flex items-center gap-1.5 rounded-xl border border-surface-gray/60 bg-slate-900/80 px-3 py-1.5 font-heading text-xs font-bold text-slate-200 transition hover:border-accent-cyan/60"
          title="Configuraciones del estudio"
        >
          <BrandIcon name="12-ajustes" className="h-4 w-4" />
          <span className="hidden lg:inline">Ajustes</span>
        </button>

        <button
          type="button"
          onClick={onToggleStream}
          className={`flex items-center gap-2 rounded-xl px-4 py-1.5 font-heading text-xs font-bold uppercase tracking-wider transition-all ${
            isStreaming
              ? 'border border-red-400/60 bg-red-600 text-text-pure shadow-lg shadow-red-600/30'
              : 'bg-accent-blue text-text-pure shadow-glow-blue hover:bg-accent-blue/90'
          }`}
        >
          <BrandIcon
            name="01-transmision"
            className={`h-4 w-4 ${isStreaming ? 'animate-pulse' : ''}`}
          />
          {isStreaming ? 'En Vivo • Detener' : 'Iniciar Transmisión'}
        </button>
      </div>
    </header>
  );
};
