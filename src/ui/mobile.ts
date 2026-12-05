// Мобильные правки страницы (задача B6). Работает вне Phaser: подключается из index.html
// до main.ts и не трогает сцены.
//  - оверлей «Поверните телефон» заполняется текстом из i18n;
//  - на canvas гасятся контекстное меню (долгий тап) и эмулированные мышиные события
//    после касания, чтобы один тап не давал второго срабатывания кнопок.

import { subscribeLanguage, t } from '../i18n/i18n';

function renderRotateOverlay(): void {
  const title = document.getElementById('rotate-title');
  const hint = document.getElementById('rotate-hint');
  if (title) title.textContent = t('rotatePhone');
  if (hint) hint.textContent = t('rotatePhoneHint');
}

function isGameCanvas(target: EventTarget | null): boolean {
  return target instanceof HTMLCanvasElement;
}

function guardGameCanvas(): void {
  // Делегирование на #app: canvas создаёт Phaser позже, в main.ts.
  const app = document.getElementById('app');
  if (!app) return;

  app.addEventListener('contextmenu', (event) => {
    if (isGameCanvas(event.target)) event.preventDefault();
  });

  // preventDefault на touchstart/touchend не даёт браузеру отправить
  // синтетические mousedown/mouseup/click после касания: иначе Button
  // получит второе нажатие на том же месте.
  const suppressSynthetic = (event: TouchEvent): void => {
    if (isGameCanvas(event.target) && event.cancelable) event.preventDefault();
  };
  app.addEventListener('touchstart', suppressSynthetic, { passive: false });
  app.addEventListener('touchend', suppressSynthetic, { passive: false });
}

renderRotateOverlay();
subscribeLanguage(renderRotateOverlay);
guardGameCanvas();
