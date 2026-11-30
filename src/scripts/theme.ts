import { themeChoice, resolveTheme } from './theme-preference.mjs';
const control = document.querySelector<HTMLSelectElement>('#theme-select');
const system = window.matchMedia('(prefers-color-scheme: dark)');
let choice = 'system';
try { choice = themeChoice(localStorage.getItem('kaizten-theme')); } catch { /* System preference works without storage. */ }
function apply() {
  document.documentElement.dataset.theme = resolveTheme(choice, system.matches);
  if (control) control.value = choice;
}
control?.addEventListener('change', () => {
  choice = themeChoice(control.value);
  try { localStorage.setItem('kaizten-theme', choice); } catch { /* Keep the choice for this page. */ }
  apply();
});
system.addEventListener('change', apply);
window.addEventListener('storage', event => {
  if (event.key === 'kaizten-theme' || event.key === null) {
    choice = themeChoice(event.newValue);
    apply();
  }
});
apply();
