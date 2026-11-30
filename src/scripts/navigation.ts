const toggle = document.querySelector<HTMLButtonElement>('.nav-toggle');
const navigation = document.querySelector<HTMLElement>('#site-navigation');
if (toggle && navigation) {
  const close = () => {
    navigation.classList.remove('is-open');
    toggle.setAttribute('aria-expanded', 'false');
  };
  toggle.addEventListener('click', () => {
    const open = navigation.classList.toggle('is-open');
    toggle.setAttribute('aria-expanded', String(open));
  });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && navigation.classList.contains('is-open')) {
      close();
      toggle.focus();
    }
  });
  document.addEventListener('click', event => {
    if (event.target instanceof Node && !navigation.contains(event.target) && !toggle.contains(event.target)) close();
  });
  navigation.addEventListener('click', event => {
    if (event.target instanceof Element && event.target.closest('a')) close();
  });
  window.matchMedia('(min-width: 64rem)').addEventListener('change', close);
}
