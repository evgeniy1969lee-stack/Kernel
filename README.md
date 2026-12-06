# Щелкунчик: Всё решает снег

Браузерная пошаговая тактическая игра на сетке, созданная за 56 часов для рождественского хакатона на **Phaser 3 + TypeScript + Vite**.

Щелкунчик защищает новогоднюю ёлку от армии мышей и Мышиного Короля, используя снег как главную игровую механику: катать снежный ком, строить сугробы, толкать врагов на лёд и следить за таянием у камина. Полное прохождение (5 уровней) занимает 3–10 минут.

---

## Запуск и сборка

Требуется Node.js 20+.

```bash
npm install      # установка зависимостей
npm run dev      # локальный запуск в режиме разработки
npm test         # запуск unit-тестов игровой логики (Vitest)
npm run build    # проверка типов TypeScript и продакшн-сборка в dist/
npm run preview  # локальный предпросмотр собранного dist/
```

После слияния в `main` GitHub Actions (`.github/workflows/deploy.yml`) автоматически собирает `dist/` и публикует игру на GitHub Pages.

---

## Управление

### ПК
- **Мышь (ЛКМ):** выбор действия на панели и выбор клетки на сетке.
- **Клавиши `1–4`:** быстрый выбор одного из четырёх действий со снегом.
- **`Esc`:** открыть / закрыть меню паузы.

### Телефон (тач)
- **Тап:** выбор действия на панели действий и тап по подсвеченной клетке на поле.
- Кнопки адаптированы под экран телефона (размер не менее 44×44 px, без механик, зависящих от наведения курсора).

---

## Звук

Управление звуком реализовано в `src/audio/AudioManager.ts` и `src/audio/keys.ts`:
- **Громкость:** музыка — `30%`, звуковые эффекты — `100%`.
- **Mute:** `AudioManager.setMuted(bool)` выключает звук и сохраняет выбор в `localStorage` (`nutcracker_audio_muted`).
- **Музыка сцен:**
  - Меню — «Марш» (аранжировка по мотивам П. И. Чайковского);
  - Уровни 1–4 — чередование «Танец феи Драже» и «Вальс цветов»;
  - Уровень 5 (Мышиный Король) — отдельная боевая минорная аранжировка;
  - Экран результата — праздничная рождественская фанфара.
- **Звуковые эффекты (10 шт.):** катание кома, попадание снежка, скольжение по льду, таяние сугроба, урон ёлке, призыв мыши, победа, поражение, клик по кнопке, оглушение.

---

## Структура проекта

```text
.
├── .github/workflows/deploy.yml  # Автодеплой в GitHub Pages
├── AGENTS.md                     # Правила и структура для ИИ-ассистентов команды
├── index.html                    # Точка входа HTML5 (1280×720 FIT)
├── public/
│   └── audio/
│       ├── music/                # Фоновая музыка (Public Domain / CC0)
│       └── sfx/                  # Звуковые эффекты (CC0)
├── src/
│   ├── main.ts                   # Конфигурация Phaser.Game
│   ├── scenes/                   # Boot, Menu, Intro, Game, Result
│   ├── game/                     # Чистая логика без импортов Phaser
│   │   ├── actions/              # Четыре действия со снегом
│   │   └── mice/                 # Движение мышей, pathfinding, Король
│   ├── ui/                       # HUD, панель действий, спрайты и оверлеи
│   ├── data/                     # balance.json и levels.json
│   ├── i18n/{ru,kz,en}/          # story.json и ui.json на 3 языках
│   ├── audio/                    # AudioManager и ключи аудио
│   └── storage/                  # Сохранение рекордов, языка и mute
└── tests/                        # Unit-тесты игровой логики
```

---

## Источники ассетов и лицензии

Все ассеты используются строго по свободным лицензиям (**CC0 / CC BY / Public Domain / OFL**).

| Файл | Автор | Лицензия | Ссылка |
| :--- | :--- | :--- | :--- |
| Исходный код и заглушки сцен (`src/`) | Команда проекта Kernel | MIT / Original | Репозиторий проекта |
| `public/fonts/NotoSerif-Regular.ttf`, `public/fonts/OFL.txt` | The Noto Project Authors | SIL Open Font License 1.1 | https://github.com/notofonts/noto-fonts/tree/main/hinted/ttf/NotoSerif |
| `public/audio/music/menu_march.wav` | П. И. Чайковский (1892, Public Domain); синтез-аранжировка команды Kernel | Public Domain / CC0 | https://imslp.org/wiki/The_Nutcracker_(suite),_Op.71a_(Tchaikovsky,_Pyotr) |
| `public/audio/music/level_fairy.wav` | П. И. Чайковский (1892, Public Domain); синтез-аранжировка команды Kernel | Public Domain / CC0 | https://imslp.org/wiki/The_Nutcracker_(suite),_Op.71a_(Tchaikovsky,_Pyotr) |
| `public/audio/music/level_waltz.wav` | П. И. Чайковский (1892, Public Domain); синтез-аранжировка команды Kernel | Public Domain / CC0 | https://imslp.org/wiki/The_Nutcracker_(suite),_Op.71a_(Tchaikovsky,_Pyotr) |
| `public/audio/music/boss_king.wav` | Команда проекта Kernel (по мотивам «Щелкунчика», Public Domain) | CC0 | Оригинальный синтез в рамках хакатона |
| `public/audio/music/result_theme.wav` | Команда проекта Kernel | CC0 | Оригинальный синтез в рамках хакатона |
| `public/audio/sfx/snowball_roll.wav` | Команда проекта Kernel | CC0 | Оригинальный процедурный синтез (PCM WAV) |
| `public/audio/sfx/snowball_hit.wav` | Команда проекта Kernel | CC0 | Оригинальный процедурный синтез (PCM WAV) |
| `public/audio/sfx/ice_slide.wav` | Команда проекта Kernel | CC0 | Оригинальный процедурный синтез (PCM WAV) |
| `public/audio/sfx/snowdrift_melt.wav` | Команда проекта Kernel | CC0 | Оригинальный процедурный синтез (PCM WAV) |
| `public/audio/sfx/tree_damage.wav` | Команда проекта Kernel | CC0 | Оригинальный процедурный синтез (PCM WAV) |
| `public/audio/sfx/mouse_summon.wav` | Команда проекта Kernel | CC0 | Оригинальный процедурный синтез (PCM WAV) |
| `public/audio/sfx/victory.wav` | Команда проекта Kernel | CC0 | Оригинальный процедурный синтез (PCM WAV) |
| `public/audio/sfx/defeat.wav` | Команда проекта Kernel | CC0 | Оригинальный процедурный синтез (PCM WAV) |
| `public/audio/sfx/ui_click.wav` | Команда проекта Kernel | CC0 | Оригинальный процедурный синтез (PCM WAV) |
| Звуки мышей: шаг, писк, скольжение (`src/audio/mouseSfx.ts`) | Команда проекта Kernel | CC0 | Процедурный, собственный: генерируются кодом через WebAudio, внешних файлов нет; громкость 35% от звуков действий |
| `public/audio/sfx/stun.wav` | Команда проекта Kernel | CC0 | Оригинальный процедурный синтез (PCM WAV) |
| Процедурный UI, 3D-тайлы и частицы (`src/ui/TileView.ts`, `ornateChrome.ts`, `SnowEffects.ts`, `PauseShieldButton.ts`) | Команда проекта Kernel | MIT / Original | Оригинальный код команды (Phaser Graphics) |
| `public/assets/bg/room_bg.png`, `menu_bg.png` | Google Gemini Image Generation (Antigravity) + ресайз/оптимизация команды Kernel | Google Generative AI Terms (свободное использование вывода; оригинальная работа в рамках хакатона) | https://ai.google.dev/gemini-api/terms |
| `public/assets/props/prop_tree.png`, `prop_fireplace.png`, `prop_snowdrift.png` | Google Gemini Image Generation (Antigravity) + хромакей/альфа-постобработка (Python Pillow, команда Kernel) | Google Generative AI Terms (свободное использование вывода; не копирует коммерческий арт) | https://ai.google.dev/gemini-api/terms |
| `public/assets/sprites/nutcracker.png`, `snowman.png`, `snowball.png` | Google Gemini Image Generation (Antigravity) + хромакей/альфа-постобработка (Python Pillow, команда Kernel) | Google Generative AI Terms (свободное использование вывода; не копирует коммерческий арт) | https://ai.google.dev/gemini-api/terms |
| `public/assets/sprites/mouse.png`, `candle_mouse.png`, `miner_mouse.png`, `mouse_king.png` | Google Gemini Image Generation (Antigravity) + хромакей/альфа-постобработка (Python Pillow, команда Kernel) | Google Generative AI Terms (свободное использование вывода; не копирует коммерческий арт) | https://ai.google.dev/gemini-api/terms |
| `public/assets/icons/icon_roll.png`, `icon_drift.png`, `icon_push.png`, `icon_snowman.png` | Команда проекта Kernel (композитинг в Python Pillow из спрайтов команды) | Google Generative AI Terms + MIT (композитинг команды) | https://ai.google.dev/gemini-api/terms |

> **Пояснение по сгенерированным спрайтам (`public/assets/`):** все 12 исходных изображений сгенерированы командой в пределах 56 часов хакатона через Google Gemini Image Generation (Antigravity) по оригинальным промптам без копирования существующих коммерческих игр, затем вручную очищены от фона (flood-fill chroma key + defringe в Python Pillow). По [условиям Google Generative AI](https://ai.google.dev/gemini-api/terms) Google не претендует на права собственности на сгенерированный вывод; команда свободно использует эти файлы в проекте хакатона.

## Пасхалки и источники

Пасхалки — необязательные визуальные детали, которые не влияют на логику игры.

| Файл / модуль | Автор | Лицензия | Ссылка |
| :--- | :--- | :--- | :--- |
| `src/ui/easter/minerMouse.ts` — мышь-шахтёр (шахтёрская лампа поверх базовой мыши) | Команда проекта Kernel (оригинал) | Оригинал команды | Репозиторий проекта |
| `src/ui/easter/shanyrakTile.ts` — узор «шанырак» (процедурная плитка) | Команда проекта Kernel (оригинал) | Оригинал команды | Репозиторий проекта |
| `public/assets/easter/miner_mouse.png` — базовая мышь (если файл добавлен) | Kenney (kenney.nl) | CC0 | https://kenney.nl/assets/micro-roguelike |

Базовая мышь берётся из CC0-набора Kenney (Micro Roguelike, https://kenney.nl/assets/micro-roguelike). Если файла `public/assets/easter/miner_mouse.png` нет, `createMinerMouseTexture` рисует простую процедурную мышь.
