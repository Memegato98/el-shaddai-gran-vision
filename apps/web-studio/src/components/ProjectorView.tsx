import React, { useEffect, useState } from 'react';
import type { ProjectorState } from '../types/ipc';
import { BrandLogo } from './BrandIcon';

const DEFAULT_STATE: ProjectorState = {
  isOpen: true,
  displayId: null,
  payload: {
    kind: 'logo',
    title: 'El Shaddai Gran Visión',
    subtitle: 'Bienvenidos a la Casa del Señor',
    lowerThird: null,
  },
};

export const ProjectorView: React.FC = () => {
  const api = window.elShaddaiAPI;
  const [state, setState] = useState<ProjectorState>(DEFAULT_STATE);

  useEffect(() => {
    let active = true;
    api?.getProjectorState().then((initial) => {
      if (active) setState(initial);
    });
    const unsubscribe = api?.onProjectorStateChanged((next) => {
      setState(next);
    });

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        api?.closeProjector();
      }
    };
    window.addEventListener('keydown', onKeyDown);

    return () => {
      active = false;
      unsubscribe?.();
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [api]);

  const { payload } = state;

  if (payload.kind === 'blank') {
    return <div className="h-screen w-screen bg-black cursor-none" />;
  }

  const ltThemeClasses =
    payload.lowerThird?.theme === 'electric-blue'
      ? 'border-accent-blue/80 from-midnight/95 to-accent-blue/25'
      : payload.lowerThird?.theme === 'radiant-cyan'
        ? 'border-accent-cyan/80 from-midnight/95 to-accent-cyan/20'
        : 'border-accent-gold/80 from-midnight/95 to-accent-gold/20';

  return (
    <div className="relative flex h-screen w-screen flex-col items-center justify-center overflow-hidden bg-gradient-to-br from-midnight via-slate-950 to-midnight px-16 py-12 text-center select-none cursor-none">
      {/* Subtle radial glow */}
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_45%,rgba(0,163,255,0.14),transparent_65%)]" />

      <div className="relative z-10 flex max-w-5xl flex-col items-center justify-center">
        {payload.kind === 'logo' && (
          <div className="flex flex-col items-center gap-6 animate-fade-in">
            <BrandLogo variant="isotipo" className="h-48 w-48 drop-shadow-[0_0_45px_rgba(0,229,255,0.35)]" />
            <h1 className="font-display text-5xl font-extrabold tracking-wide text-text-pure">
              {payload.title ?? 'El Shaddai Gran Visión'}
            </h1>
            {payload.subtitle && (
              <p className="font-heading text-2xl font-medium tracking-wider text-accent-gold">
                {payload.subtitle}
              </p>
            )}
          </div>
        )}

        {payload.kind === 'verse' && (() => {
          const text = payload.lines?.join(' ') ?? '';
          const sizeClass =
            text.length > 320
              ? 'text-xl md:text-2xl'
              : text.length > 180
                ? 'text-2xl md:text-3xl'
                : text.length > 90
                  ? 'text-3xl md:text-4xl'
                  : 'text-4xl md:text-5xl';
          return (
            <div className="flex max-h-[82vh] flex-col items-center justify-center gap-6">
              <p className={`font-heading font-semibold leading-snug text-text-pure ${sizeClass}`}>
                “{text}”
              </p>
              {payload.reference && (
                <span className="shrink-0 rounded-full border border-accent-gold/50 bg-accent-gold/10 px-6 py-2 font-heading text-xl font-bold uppercase tracking-widest text-accent-gold md:text-2xl">
                  {payload.reference}
                </span>
              )}
            </div>
          );
        })()}

        {payload.kind === 'hymn' && (() => {
          const totalChars = (payload.lines ?? []).join(' ').length;
          const lineCount = payload.lines?.length ?? 0;
          const sizeClass =
            lineCount > 6 || totalChars > 260
              ? 'text-xl md:text-2xl'
              : lineCount > 4 || totalChars > 150
                ? 'text-2xl md:text-3xl'
                : 'text-3xl md:text-5xl';
          return (
            <div className="flex max-h-[84vh] flex-col items-center justify-center gap-5">
              {payload.title && (
                <div className="shrink-0 rounded-full border border-accent-gold/40 bg-accent-gold/10 px-5 py-1.5 font-heading text-base font-bold uppercase tracking-widest text-accent-gold md:text-lg">
                  {payload.title}
                  {payload.subtitle ? ` • ${payload.subtitle}` : ''}
                </div>
              )}
              <div className={`space-y-2.5 font-heading font-semibold leading-snug text-text-pure ${sizeClass}`}>
                {(payload.lines ?? []).map((line, i) => (
                  <p key={i}>{line}</p>
                ))}
              </div>
            </div>
          );
        })()}
      </div>

      {/* Lower Third Overlay */}
      {payload.lowerThird && (
        <div
          className={`absolute bottom-10 left-12 z-20 min-w-[420px] max-w-2xl rounded-2xl border bg-gradient-to-r px-7 py-4 text-left shadow-2xl backdrop-blur-md ${ltThemeClasses}`}
        >
          <div className="font-display text-2xl font-bold text-accent-gold">
            {payload.lowerThird.title}
          </div>
          {payload.lowerThird.subtitle && (
            <div className="mt-1 font-sans text-lg text-text-pure/90">
              {payload.lowerThird.subtitle}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
