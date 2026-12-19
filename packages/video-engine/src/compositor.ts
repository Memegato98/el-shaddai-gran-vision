export interface CompositorConfig {
  width: number;
  height: number;
  fps: number;
}

export const DEFAULT_COMPOSITOR_CONFIG: CompositorConfig = {
  width: 1920,
  height: 1080,
  fps: 60,
};

export type TransitionMode = 'cut' | 'fade' | 'stinger';

export interface CompositorOverlay {
  title: string;
  subtitle?: string | null;
  theme?: 'sacred-gold' | 'electric-blue' | 'radiant-cyan' | string;
}

export interface CompositorSceneInput {
  id: number | string;
  name: string;
  accentColor?: string;
  sourceLabel?: string;
  videoElement?: HTMLVideoElement | null;
  overlay?: CompositorOverlay | null;
  lyricLines?: string[];
  reference?: string;
}

export class SceneCompositor {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private currentScene: CompositorSceneInput | null = null;
  private previousScene: CompositorSceneInput | null = null;
  private transitionMode: TransitionMode = 'fade';
  private transitionDurationMs = 300;
  private transitionStartTime = 0;
  private rafId: number | null = null;
  private isRunning = false;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    const context = canvas.getContext('2d');
    if (!context) {
      throw new Error('No se pudo inicializar el contexto 2D del compositor.');
    }
    this.ctx = context;
  }

  public start(): void {
    if (this.isRunning) return;
    this.isRunning = true;
    const renderLoop = (now: number) => {
      if (!this.isRunning) return;
      this.renderFrame(now);
      this.rafId = requestAnimationFrame(renderLoop);
    };
    this.rafId = requestAnimationFrame(renderLoop);
  }

  public stop(): void {
    this.isRunning = false;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  public setScene(
    nextScene: CompositorSceneInput,
    transition: TransitionMode = 'fade',
    durationMs = 300
  ): void {
    if (transition === 'cut' || !this.currentScene) {
      this.previousScene = null;
      this.currentScene = nextScene;
      this.transitionDurationMs = 0;
      return;
    }

    this.previousScene = this.currentScene;
    this.currentScene = nextScene;
    this.transitionMode = transition;
    this.transitionDurationMs = Math.max(50, durationMs);
    this.transitionStartTime = performance.now();
  }

  public updateOverlay(overlay: CompositorOverlay | null, lyricLines?: string[], reference?: string): void {
    if (!this.currentScene) return;
    this.currentScene = {
      ...this.currentScene,
      overlay,
      lyricLines,
      reference,
    };
  }

  private renderFrame(now: number): void {
    const { width, height } = this.canvas;
    const ctx = this.ctx;

    ctx.clearRect(0, 0, width, height);

    if (!this.currentScene) {
      this.drawIdleBackground(ctx, width, height);
      return;
    }

    let progress = 1;
    if (this.previousScene && this.transitionDurationMs > 0) {
      progress = Math.min(1, (now - this.transitionStartTime) / this.transitionDurationMs);
      if (progress >= 1) {
        this.previousScene = null;
      }
    }

    if (this.previousScene && progress < 1) {
      if (this.transitionMode === 'fade') {
        ctx.save();
        ctx.globalAlpha = 1 - progress;
        this.drawScene(ctx, this.previousScene, width, height, now);
        ctx.restore();

        ctx.save();
        ctx.globalAlpha = progress;
        this.drawScene(ctx, this.currentScene, width, height, now);
        ctx.restore();
      } else if (this.transitionMode === 'stinger') {
        const active = progress < 0.5 ? this.previousScene : this.currentScene;
        this.drawScene(ctx, active, width, height, now);
        this.drawStingerWipe(ctx, width, height, progress);
      } else {
        this.drawScene(ctx, this.currentScene, width, height, now);
      }
    } else {
      this.drawScene(ctx, this.currentScene, width, height, now);
    }
  }

  private drawIdleBackground(ctx: CanvasRenderingContext2D, width: number, height: number): void {
    const grad = ctx.createLinearGradient(0, 0, width, height);
    grad.addColorStop(0, '#0B132B');
    grad.addColorStop(1, '#111C3D');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);
  }

  private drawScene(
    ctx: CanvasRenderingContext2D,
    scene: CompositorSceneInput,
    width: number,
    height: number,
    now: number
  ): void {
    if (scene.videoElement && scene.videoElement.readyState >= 2) {
      ctx.drawImage(scene.videoElement, 0, 0, width, height);
    } else {
      const grad = ctx.createLinearGradient(0, 0, width, height);
      grad.addColorStop(0, '#0B132B');
      grad.addColorStop(0.55, '#13224A');
      grad.addColorStop(1, '#070D1F');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, width, height);

      // Subtle animated studio grid / ambient aura
      const pulse = 0.08 + Math.sin(now / 900) * 0.03;
      const radial = ctx.createRadialGradient(
        width * 0.5,
        height * 0.45,
        10,
        width * 0.5,
        height * 0.45,
        width * 0.45
      );
      radial.addColorStop(0, `rgba(0, 229, 255, ${pulse})`);
      radial.addColorStop(1, 'rgba(11, 19, 43, 0)');
      ctx.fillStyle = radial;
      ctx.fillRect(0, 0, width, height);

      // Scene title badge in center
      ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
      ctx.font = `700 ${Math.round(height * 0.075)}px Montserrat, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(scene.name, width / 2, height * 0.44);

      ctx.fillStyle = '#D4AF37';
      ctx.font = `600 ${Math.round(height * 0.034)}px Inter, sans-serif`;
      ctx.fillText(
        scene.sourceLabel ?? 'Compositor WebGL/Canvas • 1920×1080',
        width / 2,
        height * 0.54
      );
    }

    // Optional lyrics / Bible lines
    if (scene.lyricLines && scene.lyricLines.length > 0) {
      ctx.fillStyle = 'rgba(11, 19, 43, 0.72)';
      ctx.fillRect(width * 0.08, height * 0.62, width * 0.84, height * 0.22);
      ctx.fillStyle = '#FFFFFF';
      ctx.font = `600 ${Math.round(height * 0.04)}px Montserrat, sans-serif`;
      ctx.textAlign = 'center';
      scene.lyricLines.slice(0, 2).forEach((line, idx) => {
        ctx.fillText(line, width / 2, height * (0.7 + idx * 0.065));
      });
      if (scene.reference) {
        ctx.fillStyle = '#D4AF37';
        ctx.font = `700 ${Math.round(height * 0.028)}px Inter, sans-serif`;
        ctx.fillText(scene.reference, width / 2, height * 0.81);
      }
    }

    // Lower Third overlay
    if (scene.overlay) {
      const boxX = width * 0.05;
      const boxY = height * 0.79;
      const boxW = width * 0.55;
      const boxH = height * 0.14;
      const borderColor =
        scene.overlay.theme === 'electric-blue'
          ? '#00A3FF'
          : scene.overlay.theme === 'radiant-cyan'
            ? '#00E5FF'
            : '#D4AF37';

      ctx.fillStyle = 'rgba(11, 19, 43, 0.9)';
      ctx.fillRect(boxX, boxY, boxW, boxH);
      ctx.fillStyle = borderColor;
      ctx.fillRect(boxX, boxY, Math.max(4, width * 0.008), boxH);

      ctx.textAlign = 'left';
      ctx.fillStyle = '#D4AF37';
      ctx.font = `700 ${Math.round(height * 0.038)}px Syne, Montserrat, sans-serif`;
      ctx.fillText(scene.overlay.title, boxX + width * 0.025, boxY + boxH * 0.38);

      if (scene.overlay.subtitle) {
        ctx.fillStyle = '#FFFFFF';
        ctx.font = `500 ${Math.round(height * 0.026)}px Inter, sans-serif`;
        ctx.fillText(scene.overlay.subtitle, boxX + width * 0.025, boxY + boxH * 0.72);
      }
    }
  }

  private drawStingerWipe(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    progress: number
  ): void {
    const bandWidth = width * 0.28;
    const x = -bandWidth + progress * (width + bandWidth * 2);
    const grad = ctx.createLinearGradient(x, 0, x + bandWidth, 0);
    grad.addColorStop(0, 'rgba(0, 163, 255, 0)');
    grad.addColorStop(0.5, 'rgba(212, 175, 55, 0.92)');
    grad.addColorStop(1, 'rgba(0, 229, 255, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(x, 0, bandWidth, height);
  }
}
