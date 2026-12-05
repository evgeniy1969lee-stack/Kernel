// Ключи текстур и анимаций (этап 2 — координация с Жанзаком и Бекой).
// Загружаются в BootScene.preload(); все пути относительно public/.

export const TEXTURE_KEYS = {
  // Фоны
  roomBg: 'bg_room',
  menuBg: 'bg_menu',
  // Декор локации
  propTree: 'prop_tree',
  propFireplace: 'prop_fireplace',
  propSnowdrift: 'prop_snowdrift',
  // Спрайты персонажей и объектов
  nutcracker: 'sprite_nutcracker',
  snowman: 'sprite_snowman',
  snowball: 'sprite_snowball',
  mouse: 'sprite_mouse',
  candleMouse: 'sprite_candle_mouse',
  minerMouse: 'sprite_miner_mouse',
  mouseKing: 'sprite_mouse_king',
  // Иконки панели действий
  iconRoll: 'icon_roll',
  iconDrift: 'icon_drift',
  iconPush: 'icon_push',
  iconSnowman: 'icon_snowman',
  // Процедурные частицы (генерируются в BootScene)
  particleSnow: 'particle_snow',
  particleSpark: 'particle_spark',
} as const;

export const TEXTURE_PATHS: Record<
  Exclude<
    (typeof TEXTURE_KEYS)[keyof typeof TEXTURE_KEYS],
    'particle_snow' | 'particle_spark'
  >,
  string
> = {
  [TEXTURE_KEYS.roomBg]: 'assets/bg/room_bg.png',
  [TEXTURE_KEYS.menuBg]: 'assets/bg/menu_bg.png',
  [TEXTURE_KEYS.propTree]: 'assets/props/prop_tree.png',
  [TEXTURE_KEYS.propFireplace]: 'assets/props/prop_fireplace.png',
  [TEXTURE_KEYS.propSnowdrift]: 'assets/props/prop_snowdrift.png',
  [TEXTURE_KEYS.nutcracker]: 'assets/sprites/nutcracker.png',
  [TEXTURE_KEYS.snowman]: 'assets/sprites/snowman.png',
  [TEXTURE_KEYS.snowball]: 'assets/sprites/snowball.png',
  [TEXTURE_KEYS.mouse]: 'assets/sprites/mouse.png',
  [TEXTURE_KEYS.candleMouse]: 'assets/sprites/candle_mouse.png',
  [TEXTURE_KEYS.minerMouse]: 'assets/sprites/miner_mouse.png',
  [TEXTURE_KEYS.mouseKing]: 'assets/sprites/mouse_king.png',
  [TEXTURE_KEYS.iconRoll]: 'assets/icons/icon_roll.png',
  [TEXTURE_KEYS.iconDrift]: 'assets/icons/icon_drift.png',
  [TEXTURE_KEYS.iconPush]: 'assets/icons/icon_push.png',
  [TEXTURE_KEYS.iconSnowman]: 'assets/icons/icon_snowman.png',
};

/**
 * Документированные ключи анимаций персонажей (для координации с Жанзаком — пасхалки и события).
 */
export const ANIMATION_KEYS = {
  nutcrackerIdle: 'nutcracker_idle',
  nutcrackerRoll: 'nutcracker_roll',
  nutcrackerBuild: 'nutcracker_build',
  nutcrackerPush: 'nutcracker_push',
  nutcrackerSnowman: 'nutcracker_snowman',
  nutcrackerDefeat: 'nutcracker_defeat',
  mouseIdle: 'mouse_idle',
  mouseWalk: 'mouse_walk',
  mouseHit: 'mouse_hit',
  mouseStunned: 'mouse_stunned',
  kingIdle: 'king_idle',
  kingAura: 'king_aura',
  kingStunned: 'king_stunned',
  kingDoubleDamage: 'king_double_damage',
  snowmanIdle: 'snowman_idle',
  snowmanThrow: 'snowman_throw',
} as const;
