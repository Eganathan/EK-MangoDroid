/* Generated from Command Center shared/site-theme. Run npm run theme:sync there. */
(() => {
  const toggle = document.querySelector('.theme-toggle');
  const adaptTheme = () => {
    if (document.documentElement.dataset.themeAdapter === 'papermod') {
      document.body.classList.toggle('dark', document.documentElement.dataset.theme !== 'light');
      document.getElementById('main-content')?.setAttribute('tabindex', '-1');
    }
  };
  adaptTheme();
  const updateToggle = () => {
    const dark = document.documentElement.dataset.theme !== 'light';
    toggle?.setAttribute('aria-pressed', String(dark));
  };
  updateToggle();
  window.addEventListener('ek-theme-change', () => { adaptTheme(); updateToggle(); });
  toggle?.addEventListener('click', () => {
    const theme = document.documentElement.dataset.theme === 'light' ? 'dark' : 'light';
    window.EKTheme.save(theme);
    adaptTheme();
    updateToggle();
  });
  // Menus (details.ek-menu): Escape closes and returns to its button, a click elsewhere closes, and one is open at a time.
  const openMenus = () => [...document.querySelectorAll('details.ek-menu[open]')];
  document.addEventListener('keydown', event => {
    if (event.key !== 'Escape') return;
    const menu = openMenus().find(m => m.contains(event.target)) || openMenus()[0];
    if (!menu) return;
    menu.open = false;
    menu.querySelector('summary')?.focus();
  });
  document.addEventListener('click', event => openMenus().forEach(menu => { if (!menu.contains(event.target)) menu.open = false; }));
  if (matchMedia('(max-width: 900px)').matches) {
    document.querySelectorAll('.toc').forEach(toc => { toc.open = false; });
  }
  document.querySelectorAll('.prose table').forEach(table => {
    const wrapper = document.createElement('div'); wrapper.className = 'table-scroll';
    wrapper.tabIndex = 0; wrapper.setAttribute('role', 'region'); wrapper.setAttribute('aria-label', 'Scrollable table');
    table.before(wrapper); wrapper.append(table);
  });
  // Every section heading gets a dimmed "#" in front that copies the link to that section. PaperMod pages (Blog) already have one: reuse it.
  document.querySelectorAll(':is(.prose, .post-content) :is(h2, h3, h4)[id]').forEach(heading => {
    let link = heading.querySelector(':scope > a.anchor');
    const title = [...heading.childNodes].filter(node => node !== link).map(node => node.textContent).join('').trim();
    heading.prepend(link ||= document.createElement('a'));
    link.className = 'ek-anchor'; link.href = `#${heading.id}`; link.textContent = '#';
    link.hidden = false; link.removeAttribute('aria-hidden');
    link.setAttribute('aria-label', `Copy link to section: ${title}`);
    link.addEventListener('click', event => {
      if (event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || !window.ekCopy) return;
      event.preventDefault();
      history.replaceState(history.state, '', link.hash);
      heading.scrollIntoView();
      window.ekCopy(link.href, { done: 'Link copied' });
    });
  });
  document.querySelectorAll('.prose pre').forEach(pre => {
    const code = pre.querySelector('code');
    if (!code) return;
    const button = document.createElement('button');
    button.type = 'button'; button.className = 'copy-code'; button.textContent = 'Copy';
    button.setAttribute('aria-label', 'Copy code block');
    button.addEventListener('click', () => window.ekCopy(code.textContent, { button, done: 'Code copied' }));
    pre.append(button);
  });
})();

// A live tool in an article tells its page how tall it is; the frame follows. Only frames of this site family are trusted.
window.addEventListener('message', event => {
  const data = event.data;
  if (!data || data.type !== 'ek-tool-size' || !/^https:\/\/([a-z0-9-]+\.)?eknath\.dev$|^http:\/\/localhost:\d+$/.test(event.origin)) return;
  const frame = [...document.querySelectorAll('.ek-tool iframe')].find(f => f.contentWindow === event.source);
  const height = Math.round(Number(data.height));
  if (frame && height > 0) frame.style.height = `${Math.min(Math.max(height, 160), 1400)}px`;
});
