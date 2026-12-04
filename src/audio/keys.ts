import type Phaser from 'phaser';

export const SFX_KEYS = {
  snowballRoll: 'sfx_snowball_roll',
  snowballHit: 'sfx_snowball_hit',
  iceSlide: 'sfx_ice_slide',
  snowdriftMelt: 'sfx_snowdrift_melt',
  treeDamage: 'sfx_tree_damage',
  mouseSummon: 'sfx_mouse_summon',
  victory: 'sfx_victory',
  defeat: 'sfx_defeat',
  uiClick: 'sfx_ui_click',
  stun: 'sfx_stun',
} as const;

export const MUSIC_KEYS = {
  menu: 'music_menu_march',
  levelFairy: 'music_level_fairy',
  levelWaltz: 'music_level_waltz',
  boss: 'music_boss_king',
  result: 'music_result_theme',
} as const;

export type SfxKey = (typeof SFX_KEYS)[keyof typeof SFX_KEYS];
export type MusicKey = (typeof MUSIC_KEYS)[keyof typeof MUSIC_KEYS];

export const SFX_PATHS: Record<SfxKey, string> = {
  [SFX_KEYS.snowballRoll]: 'audio/sfx/snowball_roll.wav',
  [SFX_KEYS.snowballHit]: 'audio/sfx/snowball_hit.wav',
  [SFX_KEYS.iceSlide]: 'audio/sfx/ice_slide.wav',
  [SFX_KEYS.snowdriftMelt]: 'audio/sfx/snowdrift_melt.wav',
  [SFX_KEYS.treeDamage]: 'audio/sfx/tree_damage.wav',
  [SFX_KEYS.mouseSummon]: 'audio/sfx/mouse_summon.wav',
  [SFX_KEYS.victory]: 'audio/sfx/victory.wav',
  [SFX_KEYS.defeat]: 'audio/sfx/defeat.wav',
  [SFX_KEYS.uiClick]: 'audio/sfx/ui_click.wav',
  [SFX_KEYS.stun]: 'audio/sfx/stun.wav',
};

export const MUSIC_PATHS: Record<MusicKey, string> = {
  [MUSIC_KEYS.menu]: 'audio/music/menu_march.wav',
  [MUSIC_KEYS.levelFairy]: 'audio/music/level_fairy.wav',
  [MUSIC_KEYS.levelWaltz]: 'audio/music/level_waltz.wav',
  [MUSIC_KEYS.boss]: 'audio/music/boss_king.wav',
  [MUSIC_KEYS.result]: 'audio/music/result_theme.wav',
};

/** Возвращает музыкальный трек для уровня 1–5 (1–4 чередуются, 5 — Король). */
export function musicForLevel(levelId: number | string): MusicKey {
  const num = Number(levelId);
  if (num === 5) return MUSIC_KEYS.boss;
  return num % 2 === 1 ? MUSIC_KEYS.levelFairy : MUSIC_KEYS.levelWaltz;
}

/** Загружает все звуки и музыку в Phaser Loader (вызывать в BootScene.preload). */
export function preloadAudio(scene: Phaser.Scene): void {
  for (const [key, path] of Object.entries(SFX_PATHS)) {
    scene.load.audio(key, path);
  }
  for (const [key, path] of Object.entries(MUSIC_PATHS)) {
    scene.load.audio(key, path);
  }
}
