import { describe, it, expect, vi } from 'vitest';
import {
  AudioManager,
  MUSIC_VOLUME,
  MUTE_STORAGE_KEY,
  SFX_VOLUME,
  type PlayableSound,
  type SoundManagerLike,
  type StorageLike,
} from '../src/audio/AudioManager';
import { MUSIC_KEYS, SFX_KEYS, musicForLevel } from '../src/audio/keys';
import { MOUSE_SFX_VOLUME } from '../src/audio/mouseSfx';

function createMemoryStorage(): StorageLike & { store: Map<string, string> } {
  const store = new Map<string, string>();
  return {
    store,
    getItem: (key) => store.get(key) ?? null,
    setItem: (key, value) => {
      store.set(key, value);
    },
  };
}

function createMockSoundManager() {
  const tracks: Array<{ key: string; stopped: boolean; destroyed: boolean; config: unknown }> = [];
  const playCalls: Array<{ key: string; extra: unknown }> = [];

  const sound: SoundManagerLike = {
    mute: false,
    play(key, extra) {
      playCalls.push({ key, extra });
    },
    add(key, config): PlayableSound {
      const entry = { key, stopped: false, destroyed: false, config };
      tracks.push(entry);
      return {
        play: vi.fn(),
        stop: () => {
          entry.stopped = true;
        },
        destroy: () => {
          entry.destroyed = true;
        },
      };
    },
  };

  return { sound, tracks, playCalls };
}

describe('AudioManager (D6)', () => {
  it('проигрывает все 10 звуков через playSfx на громкости 100%', () => {
    const { sound, playCalls } = createMockSoundManager();
    const manager = new AudioManager(sound, createMemoryStorage());

    const allSfx = Object.values(SFX_KEYS);
    expect(allSfx).toHaveLength(10);

    for (const key of allSfx) {
      manager.playSfx(key);
    }

    expect(playCalls).toHaveLength(10);
    for (const call of playCalls) {
      expect(call.extra).toEqual({ volume: SFX_VOLUME });
    }
  });

  it('переключает музыку между сценами на громкости 30% и не перезапускает тот же трек', () => {
    const { sound, tracks } = createMockSoundManager();
    const manager = new AudioManager(sound, createMemoryStorage());

    manager.playMusic(MUSIC_KEYS.menu);
    expect(manager.getCurrentMusic()).toBe(MUSIC_KEYS.menu);
    expect(tracks).toHaveLength(1);
    expect(tracks[0]!.config).toEqual({ volume: MUSIC_VOLUME, loop: true });

    // Повторный вызов того же трека не создаёт дубликат
    manager.playMusic(MUSIC_KEYS.menu);
    expect(tracks).toHaveLength(1);

    // Переключение на уровень останавливает прошлый трек
    manager.playMusic(MUSIC_KEYS.levelFairy);
    expect(tracks[0]!.stopped).toBe(true);
    expect(tracks[0]!.destroyed).toBe(true);
    expect(tracks).toHaveLength(2);
    expect(manager.getCurrentMusic()).toBe(MUSIC_KEYS.levelFairy);

    // Экран результата проигрывается без бесконечного зацикливания
    manager.playMusic(MUSIC_KEYS.result);
    expect(tracks[2]!.config).toEqual({ volume: MUSIC_VOLUME, loop: false });
  });

  it('сохраняет mute в localStorage и восстанавливает после перезагрузки', () => {
    const storage = createMemoryStorage();
    const first = createMockSoundManager();
    const manager1 = new AudioManager(first.sound, storage);

    expect(manager1.isMuted()).toBe(false);
    manager1.setMuted(true);

    expect(manager1.isMuted()).toBe(true);
    expect(first.sound.mute).toBe(true);
    expect(storage.store.get(MUTE_STORAGE_KEY)).toBe('true');

    // При mute эффекты не проигрываются
    manager1.playSfx(SFX_KEYS.uiClick);
    expect(first.playCalls).toHaveLength(0);

    // Эмуляция перезагрузки страницы: новый AudioManager читает состояние из storage
    const second = createMockSoundManager();
    const manager2 = new AudioManager(second.sound, storage);
    expect(manager2.isMuted()).toBe(true);
    expect(second.sound.mute).toBe(true);

    manager2.toggleMute();
    expect(manager2.isMuted()).toBe(false);
    expect(second.sound.mute).toBe(false);
    expect(storage.store.get(MUTE_STORAGE_KEY)).toBe('false');
  });

  it('безопасно работает, если localStorage недоступен', () => {
    const brokenStorage: StorageLike = {
      getItem: () => {
        throw new Error('SecurityError');
      },
      setItem: () => {
        throw new Error('SecurityError');
      },
    };
    const { sound } = createMockSoundManager();
    const manager = new AudioManager(sound, brokenStorage);

    expect(() => manager.setMuted(true)).not.toThrow();
    expect(manager.isMuted()).toBe(true);
  });

  it('musicForLevel чередует треки для уровней 1–4 и выдаёт босса на уровне 5', () => {
    expect(musicForLevel(1)).toBe(MUSIC_KEYS.levelFairy);
    expect(musicForLevel(2)).toBe(MUSIC_KEYS.levelWaltz);
    expect(musicForLevel(3)).toBe(MUSIC_KEYS.levelFairy);
    expect(musicForLevel(4)).toBe(MUSIC_KEYS.levelWaltz);
    expect(musicForLevel(5)).toBe(MUSIC_KEYS.boss);
  });
});

describe('звуки мышей (процедурные)', () => {
  it('идут через AudioManager, тише действий, с паузой между повторами', () => {
    const play = vi.fn();
    const manager = new AudioManager(null, createMemoryStorage(), { play });
    manager.playMouseSfx('step', 1000);
    manager.playMouseSfx('step', 1050); // слишком рано
    manager.playMouseSfx('step', 1200);
    manager.playMouseSfx('squeak', 1200);
    expect(play.mock.calls.map((c) => c[0])).toEqual(['step', 'step', 'squeak']);
    expect(MOUSE_SFX_VOLUME).toBeLessThan(SFX_VOLUME);
    expect(play.mock.calls[0]![1]).toBe(MOUSE_SFX_VOLUME);
  });

  it('при mute звуков мышей нет', () => {
    const play = vi.fn();
    const manager = new AudioManager(null, createMemoryStorage(), { play });
    manager.setMuted(true);
    manager.playMouseSfx('slide', 5000);
    expect(play).not.toHaveBeenCalled();
    expect(MUSIC_VOLUME).toBe(0.3);
  });
});

describe('возобновление аудио после жеста', () => {
  function fakeTarget() {
    const handlers = new Map<string, () => void>();
    return {
      handlers,
      addEventListener: (name: string, fn: () => void) => void handlers.set(name, fn),
      removeEventListener: (name: string) => void handlers.delete(name),
    };
  }
  const flush = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0));

  it('на первом жесте возобновляет Phaser и синтезатор, затем снимает обработчики', async () => {
    const phaserCtx = { state: 'suspended', resume: vi.fn(async () => { phaserCtx.state = 'running'; }) };
    const unlock = vi.fn();
    const sound = { mute: false, context: phaserCtx, unlock, play: vi.fn(), add: vi.fn() } as unknown as SoundManagerLike;
    const synthResume = vi.fn(async () => true);
    const manager = new AudioManager(sound, createMemoryStorage(), { play: vi.fn(), resume: synthResume });
    const target = fakeTarget();
    manager.unlockOnGesture(target);
    expect([...target.handlers.keys()].sort()).toEqual(['keydown', 'pointerdown', 'touchend']);
    target.handlers.get('keydown')!();
    await flush();
    expect(phaserCtx.resume).toHaveBeenCalledTimes(1);
    expect(unlock).toHaveBeenCalled();
    expect(synthResume).toHaveBeenCalledTimes(1);
    expect(target.handlers.size).toBe(0);
  });

  it('если контекст ещё suspended, обработчики остаются до следующего жеста', async () => {
    const manager = new AudioManager(null, createMemoryStorage(), { play: vi.fn(), resume: vi.fn(async () => false) });
    const target = fakeTarget();
    manager.unlockOnGesture(target);
    target.handlers.get('pointerdown')!();
    await flush();
    expect(target.handlers.size).toBe(3);
  });
});
