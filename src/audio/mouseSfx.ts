// Звуки мышей: процедурные (WebAudio), без внешних файлов. Источник — собственный код команды (CC0).
// Громче 0.35 не поднимать: мыши тише действий игрока (SFX_VOLUME = 1.0).

export type MouseSfx = 'step' | 'squeak' | 'slide';

/** Громкость звуков мышей относительно звуков действий. */
export const MOUSE_SFX_VOLUME = 0.35;

/** Минимальная пауза между одинаковыми звуками, мс: много мышей не превращаются в трескотню. */
export const MOUSE_SFX_MIN_GAP_MS: Record<MouseSfx, number> = { step: 140, squeak: 60, slide: 200 };

export interface MouseSynth {
  play(kind: MouseSfx, volume: number): void;
  /** Создаёт контекст (если нужно) и возобновляет его. Вызывать из обработчика жеста игрока. */
  resume?(): Promise<boolean>;
}

type AudioContextCtor = new () => AudioContext;

/** Синтезатор на WebAudio. Контекст создаётся лениво (после первого жеста игрока). */
export class WebAudioMouseSynth implements MouseSynth {
  private ctx: AudioContext | null = null;
  private noise: AudioBuffer | null = null;

  private context(): AudioContext | null {
    if (this.ctx) return this.ctx;
    const g = globalThis as { AudioContext?: AudioContextCtor; webkitAudioContext?: AudioContextCtor };
    const Ctor = g.AudioContext ?? g.webkitAudioContext;
    if (!Ctor) return null;
    try {
      this.ctx = new Ctor();
    } catch {
      return null;
    }
    return this.ctx;
  }

  private noiseBuffer(ctx: AudioContext): AudioBuffer {
    if (this.noise) return this.noise;
    const length = Math.floor(ctx.sampleRate * 0.4);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    // Детерминированный шум (LCG): без Math.random, чтобы звук был одинаковым.
    let seed = 12345;
    for (let i = 0; i < length; i++) {
      seed = (Math.imul(seed, 1664525) + 1013904223) | 0;
      data[i] = ((seed >>> 8) / 8388608) - 1;
    }
    this.noise = buffer;
    return buffer;
  }

  /** true, если контекст запущен (running). */
  async resume(): Promise<boolean> {
    const ctx = this.context();
    if (!ctx) return true; // WebAudio нет: ждать нечего
    if (ctx.state === 'suspended') {
      try {
        await ctx.resume();
      } catch {
        return false;
      }
    }
    return ctx.state === 'running';
  }

  play(kind: MouseSfx, volume: number): void {
    const ctx = this.context();
    if (!ctx) return;
    if (ctx.state === 'suspended') void ctx.resume().catch(() => undefined);
    const t0 = ctx.currentTime;
    const gain = ctx.createGain();
    gain.connect(ctx.destination);

    if (kind === 'squeak') {
      // Писк: быстрый свип вверх с затуханием.
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(1500, t0);
      osc.frequency.exponentialRampToValueAtTime(2700, t0 + 0.07);
      osc.frequency.exponentialRampToValueAtTime(2100, t0 + 0.12);
      gain.gain.setValueAtTime(volume * 0.6, t0);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.13);
      osc.connect(gain);
      osc.start(t0);
      osc.stop(t0 + 0.14);
      return;
    }

    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer(ctx);
    const filter = ctx.createBiquadFilter();
    if (kind === 'step') {
      // Шаг: короткий «цок» шумом через узкий полосовой фильтр.
      filter.type = 'bandpass';
      filter.frequency.value = 1800;
      filter.Q.value = 2.5;
      gain.gain.setValueAtTime(volume * 0.5, t0);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.045);
      src.connect(filter);
      filter.connect(gain);
      src.start(t0);
      src.stop(t0 + 0.05);
    } else {
      // Скольжение по льду: шум с проходящим вниз фильтром.
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(3200, t0);
      filter.frequency.exponentialRampToValueAtTime(500, t0 + 0.32);
      filter.Q.value = 4;
      gain.gain.setValueAtTime(volume * 0.5, t0);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.34);
      src.connect(filter);
      filter.connect(gain);
      src.start(t0);
      src.stop(t0 + 0.35);
    }
  }
}
