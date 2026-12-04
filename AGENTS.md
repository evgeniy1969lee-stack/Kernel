# AGENTS.md — Щелкунчик: Всё решает снег

Короткая памятка для ИИ-ассистентов команды (Codex, Antigravity, Claude).
Полный бриф в проекте: раздел 5 — правила, раздел 6 — уровни, раздел 7 — сюжет, раздел 9 — звук, раздел 12 — чек-лист.

## Стек и команды
- **Стек:** Phaser 3 + TypeScript + Vite + Vitest (только браузер, без реального времени, Unity и других движков).
- **Логический размер:** `1280×720` (`Phaser.Scale.FIT`, ПК + телефон).
- **Команды:**
  - `npm run dev` — локальный запуск
  - `npm test` — unit-тесты логики (`vitest run`)
  - `npm run build` — проверка типов (`tsc --noEmit`) и сборка в `dist/`

## Структура папок
```text
src/
  main.ts           # точка входа Phaser 3
  scenes/           # Boot, Menu, Intro, Game, Result
  game/             # ЧИСТАЯ логика (без импорта Phaser!)
    actions/        # 4 действия со снегом
    mice/           # логика мышей, pathfinding, Мышиный Король
  ui/               # HUD, ActionBar, TileView, NutcrackerView, экраны
  data/             # balance.json и levels.json
  i18n/{ru,kz,en}/  # story.json (Даник) и ui.json (Бека)
  audio/            # AudioManager и ключи звуков
  storage/          # localStorage (рекорды, язык, mute)
public/audio/{sfx,music}/ # CC0 / CC BY аудиофайлы
tests/              # unit-тесты для src/game/
```

## Обязательные правила
1. **Никакого Phaser в `src/game/`** — вся игровая логика должна тестироваться в Node без браузера.
2. **Данные вместо хардкода:** все числа только в `src/data/balance.json`, все 5 уровней только в `src/data/levels.json`.
3. **Строки только через i18n (`ru`, `kz`, `en`):** `story.json` ведёт Даник, `ui.json` ведёт Бека.
4. **Ассеты и лицензии:** только свои/сгенерированные или CC0 / CC BY; каждый внешний файл заносится в таблицу источников в `README.md`. Не копировать арт и названия из коммерческих игр.
5. **Ветки и контракты:** работа через отдельные ветки (`danik` / `feat/<ID>`), слияние в `main` после ревью. Контракты `src/game/types.ts`, `src/data/balance.json` и `src/data/levels.json` меняются только по согласованию с лидом (Жанзак).

## Зоны ответственности
- **Даник:** скаффолд/деплой, `balance.json`, `levels.json`, `story.json`, логика мышей и Короля, Щелкунчик, звук.
- **Жанзак (лид):** `types.ts`, `Grid.ts`, `TurnManager.ts`, 4 действия, `LevelLoader`, ревью и `main`.
- **Бека:** экраны меню/результата/паузы, HUD, `ActionBar`, туториал, `ui.json`, рекорды, мобильный адаптив.
