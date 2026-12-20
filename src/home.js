// The front page: the Install the app buttons and offline support. Everything else is plain HTML.
import { setupInstall, keepOffline } from './app-shell.js';

const box = document.getElementById('toast');
let timer;
const say = (text, ms = 3000) => {
  box.textContent = text;
  box.classList.add('on');
  clearTimeout(timer);
  timer = setTimeout(() => box.classList.remove('on'), ms);
};
setupInstall([...document.querySelectorAll('.install-btn')], say);
keepOffline();
