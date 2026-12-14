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
  // A Markdown table arrives in its own box (.ek-table). One written as HTML is boxed here.
  document.querySelectorAll('.prose table').forEach(table => {
    if (table.closest('.ek-table, .table-scroll')) return;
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
  // A table box that scrolls can be reached with the keyboard; one that does not is left alone.
  document.querySelectorAll('.ek-table').forEach(box => new ResizeObserver(() => {
    const scrolls = box.scrollWidth > box.clientWidth;
    if (scrolls) { box.tabIndex = 0; box.setAttribute('role', 'region'); box.setAttribute('aria-label', 'Scrollable table'); }
    else ['tabindex', 'role', 'aria-label'].forEach(name => box.removeAttribute(name));
  }).observe(box));
  const copyButton = code => {
    const button = document.createElement('button');
    button.type = 'button'; button.className = 'copy-code'; button.textContent = 'Copy';
    button.setAttribute('aria-label', 'Copy code block');
    button.addEventListener('click', () => window.ekCopy(code.textContent, { button, done: 'Code copied' }));
    return button;
  };
  // PaperMod (Blog) adds its own Copy button to every code block.
  if (document.documentElement.dataset.themeAdapter !== 'papermod') {
    document.querySelectorAll('.ek-code').forEach(block => {
      const code = block.querySelector('pre code');
      if (code) block.querySelector('.ek-code-bar').append(copyButton(code));
    });
    document.querySelectorAll('.prose pre').forEach(pre => {
      const code = pre.querySelector('code');
      if (code && !pre.closest('.ek-code')) pre.append(copyButton(code));
    });
  }
  // Tabs: one choice at a time. Picking "macOS" in one set picks it in every set that has it, and it is remembered.
  const tabSets = [];
  const remembered = () => { try { return localStorage.getItem('ek-tab'); } catch { return null; } };
  document.querySelectorAll('[data-ek-tabs]').forEach((set, index) => {
    const panels = [...set.querySelectorAll(':scope > .ek-tab')];
    if (panels.length < 2) return;
    const list = document.createElement('div');
    list.className = 'ek-tablist'; list.setAttribute('role', 'tablist');
    const tabs = panels.map((panel, i) => {
      const tab = document.createElement('button');
      tab.type = 'button'; tab.id = `ek-tab-${index}-${i}`; tab.textContent = panel.dataset.name;
      tab.setAttribute('role', 'tab'); tab.setAttribute('aria-controls', `ek-panel-${index}-${i}`);
      panel.id = `ek-panel-${index}-${i}`; panel.setAttribute('role', 'tabpanel'); panel.setAttribute('aria-labelledby', tab.id);
      list.append(tab);
      return tab;
    });
    const show = name => {
      const at = panels.findIndex(panel => panel.dataset.name === name);
      if (at < 0) return;
      panels.forEach((panel, i) => { panel.hidden = i !== at; tabs[i].setAttribute('aria-selected', String(i === at)); tabs[i].tabIndex = i === at ? 0 : -1; });
    };
    const choose = i => {
      const name = panels[i].dataset.name;
      try { localStorage.setItem('ek-tab', name); } catch { /* private mode: the choice lasts until the page closes */ }
      tabSets.forEach(other => other(name));
    };
    tabs.forEach((tab, i) => {
      tab.addEventListener('click', () => choose(i));
      tab.addEventListener('keydown', event => {
        const step = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: tabs.length - 1 }[event.key];
        if (step === undefined) return;
        event.preventDefault();
        const next = (step + tabs.length) % tabs.length;
        choose(next); tabs[next].focus();
      });
    });
    set.prepend(list); set.dataset.ready = '';
    show(panels[0].dataset.name);
    show(remembered());
    tabSets.push(show);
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
