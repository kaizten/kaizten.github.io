export function themeChoice(value) {
  return ['light', 'dark'].includes(value) ? value : 'system';
}
export function resolveTheme(choice, systemDark) {
  const selected = themeChoice(choice);
  return selected === 'system' ? (systemDark ? 'dark' : 'light') : selected;
}
