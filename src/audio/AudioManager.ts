import { MUSIC_KEYS, type MusicKey, type SfxKey } from './keys';
import { MOUSE_SFX_MIN_GAP_MS, MOUSE_SFX_VOLUME, WebAudioMouseSynth, type MouseSfx, type MouseSynth } from './mouseSfx';

export const MUSIC_VOLUME = 0.3;
export const SFX_VOLUME = 1.0;
export const MUTE_STORAGE_KEY = 'nutcracker_audio_muted';

export interface PlayableSound {
  play(config?: { volume?: number; loop?: boolean }): boolean | void;
  stop(): boolean | void;
  destroy(): void;
}

export interface SoundManagerLike {
  mute: boolean;
  /** Контекст Phaser WebAudio (есть не у всех менеджеров). */
  context?: { state: string; resume(): Promise<void> };
  /** Разблокировка Phaser (WebAudio/HTML5), если есть. */
  unlock?(): void;
  play(key: string, extra?: { volume?: number; loop?: boolean }): boolean | void;
  add(key: string, config?: { volume?: number; loop?: boolean }): PlayableSound;
  get?(key: string): PlayableSound | null;
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

function getDefaultStorage(): StorageLike | null {
  try {
    if (typeof globalThis !== 'undefined' && 'localStorage' in globalThis && globalThis.localStorage) {
      return globalThis.localStorage;
    }
  } catch {
    return null;
  }
  return null;
}

/**
 * Централизованный менеджер звука и музыки (D6).
 * Громкость музыки 30%, эффектов 100%, состояние mute сохраняется в localStorage.
 */
export class AudioManager {
  private sound: SoundManagerLike | null = null;
  private storage: StorageLike | null;
  private muted: boolean;
  private currentMusicKey: MusicKey | null = null;
  private currentMusicTrack: PlayableSound | null = null;
  private readonly synth: MouseSynth;
  private readonly lastMouseSfxAt = new Map<MouseSfx, number>();

  constructor(sound?: SoundManagerLike | null, storage?: StorageLike | null, synth?: MouseSynth) {
    this.synth = synth ?? new WebAudioMouseSynth();
    this.storage = storage === undefined ? getDefaultStorage() : storage;
    this.muted = this.readMutedFromStorage();
    if (sound) {
      this.attachSoundManager(sound);
    }
  }

  private readMutedFromStorage(): boolean {
    try {
      return this.storage?.getItem(MUTE_STORAGE_KEY) === 'true';
    } catch {
      return false;
    }
  }

  private writeMutedToStorage(muted: boolean): void {
    try {
      this.storage?.setItem(MUTE_STORAGE_KEY, muted ? 'true' : 'false');
    } catch {
      // Игнорируем ошибку в приватном режиме браузера
    }
  }

  /**
   * Возобновляет аудио после первого жеста игрока: браузеры держат AudioContext в 'suspended'
   * до pointerdown/keydown/touchend. Обработчики одноразовые: снимаются, когда все контексты
   * (наш синтезатор и Phaser) запущены. Возвращает функцию отписки.
   */
  unlockOnGesture(target: Pick<EventTarget, 'addEventListener' | 'removeEventListener'>): () => void {
    const events = ['pointerdown', 'keydown', 'touchend'] as const;
    let busy = false;
    const remove = (): void => {
      for (const name of events) target.removeEventListener(name, handler, true);
    };
    const handler = (): void => {
      if (busy) return;
      busy = true;
      void this.resumeContexts()
        .then((running) => {
          if (running) remove();
        })
        .finally(() => {
          busy = false;
        });
    };
    for (const name of events) target.addEventListener(name, handler, true);
    return remove;
  }

  /** Возобновляет контексты. true — все запущены. */
  async resumeContexts(): Promise<boolean> {
    let running = true;
    try {
      this.sound?.unlock?.();
      const ctx = this.sound?.context;
      if (ctx && ctx.state === 'suspended') await ctx.resume();
      if (ctx && ctx.state !== 'running') running = false;
    } catch {
      running = false;
    }
    try {
      if (this.synth.resume && !(await this.synth.resume())) running = false;
    } catch {
      running = false;
    }
    return running;
  }

  /** Подключает Phaser SoundManager (например, `scene.sound`). */
  attachSoundManager(sound: SoundManagerLike): void {
    this.sound = sound;
    this.sound.mute = this.muted;
  }

  /** Проигрывает звуковой эффект на громкости 100%. */
  playSfx(key: SfxKey): void {
    if (!this.sound || this.muted) return;
    try {
      this.sound.play(key, { volume: SFX_VOLUME });
    } catch {
      // Не ломаем игру, если конкретный ключ ещё не загружен
    }
  }

  /**
   * Звук мыши (шаг, писк, скольжение): процедурный, тише действий, с паузой между повторами.
   * nowMs — время вызова в мс (для тестов; по умолчанию performance.now()).
   */
  playMouseSfx(kind: MouseSfx, nowMs: number = globalThis.performance?.now() ?? Date.now()): void {
    if (this.muted) return;
    const last = this.lastMouseSfxAt.get(kind);
    if (last !== undefined && nowMs - last < MOUSE_SFX_MIN_GAP_MS[kind]) return;
    this.lastMouseSfxAt.set(kind, nowMs);
    try {
      this.synth.play(kind, MOUSE_SFX_VOLUME);
    } catch {
      // Звук не должен ломать игру
    }
  }

  /** Переключает фоновую музыку на громкости 30%. */
  playMusic(key: MusicKey): void {
    if (this.currentMusicKey === key && this.currentMusicTrack) {
      return;
    }

    this.stopMusic();
    this.currentMusicKey = key;

    if (!this.sound) return;

    try {
      const loop = key !== MUSIC_KEYS.result;
      const track = this.sound.add(key, { volume: MUSIC_VOLUME, loop });
      track.play({ volume: MUSIC_VOLUME, loop });
      this.currentMusicTrack = track;
    } catch {
      this.currentMusicTrack = null;
    }
  }

  /** Останавливает текущую фоновую музыку. */
  stopMusic(): void {
    if (this.currentMusicTrack) {
      try {
        this.currentMusicTrack.stop();
        this.currentMusicTrack.destroy();
      } catch {
        // Игнорируем, если трек уже освобождён
      }
      this.currentMusicTrack = null;
    }
    this.currentMusicKey = null;
  }

  /** Включает или выключает звук и сохраняет состояние в localStorage. */
  setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.sound) {
      this.sound.mute = muted;
    }
    this.writeMutedToStorage(muted);
  }

  isMuted(): boolean {
    return this.muted;
  }

  toggleMute(): boolean {
    this.setMuted(!this.muted);
    return this.muted;
  }

  getCurrentMusic(): MusicKey | null {
    return this.currentMusicKey;
  }
}

export const audioManager = new AudioManager();
