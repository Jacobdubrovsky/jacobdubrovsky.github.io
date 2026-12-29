// The menu: built from the page's sections. It follows the scroll and sweeps between pages.
(() => {
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const root = document.documentElement;

  /* ---------- Menu: built from every element with data-nav="Label" ---------- */
  const nav = $('.site-nav'), list = $('ul', nav), button = $('.menu-button', nav), brand = $('.brand', nav);
  brand.textContent = $('.hero h1').textContent.trim();
  const sections = $$('[data-nav]');
  const links = sections.map(section => {
    const item = document.createElement('li'), link = document.createElement('a');
    link.href = `#${section.id}`;
    link.textContent = section.dataset.nav;
    item.append(link);
    list.append(item);
    return link;
  });
  function setMenu(open) {
    nav.classList.toggle('menu-open', open);
    root.classList.toggle('menu-lock', open);
    button.setAttribute('aria-expanded', open);
    button.textContent = open ? 'Close' : 'Menu';
  }
  function fit() {
    // Measuring means laying the links out in a row for a moment. With transitions off,
    // the hidden full-screen menu can't flash up while that happens.
    list.style.transition = 'none';
    nav.classList.remove('compact');
    const style = getComputedStyle(nav);
    const room = nav.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
    if (list.scrollWidth + brand.offsetWidth + 40 > room) nav.classList.add('compact');
    else setMenu(false);
    getComputedStyle(list).opacity; // apply the result before transitions come back
    list.style.transition = '';
  }
  button.addEventListener('click', () => setMenu(!nav.classList.contains('menu-open')));
  list.addEventListener('click', e => { if (e.target.closest('a')) setMenu(false); });
  brand.addEventListener('click', () => setMenu(false));
  addEventListener('keydown', e => {
    if (e.key === 'Escape' && nav.classList.contains('menu-open')) { setMenu(false); button.focus(); }
  });
  nav.addEventListener('focusout', e => { if (e.relatedTarget && !nav.contains(e.relatedTarget)) setMenu(false); });

  /* ---------- Moving between pages: the veil rises, the page changes behind it, the veil leaves ---------- */
  const veil = $('.veil'), veilName = $('p', veil), veilLogo = $('img', veil);
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  sections.concat($('#top')).forEach(s => { s.tabIndex = -1; });
  let moving = false;
  const sweep = (from, to, duration, easing) =>
    veil.animate([{ transform: `translateY(${from})` }, { transform: `translateY(${to})` }], { duration, easing, fill: 'forwards' }).finished;
  nav.addEventListener('click', async e => {
    const link = e.target.closest('a');
    if (!link || still || e.button || e.metaKey || e.ctrlKey || e.shiftKey) return;
    e.preventDefault();
    if (moving) return;
    moving = true;
    const target = $(link.hash), logo = target.dataset.logo;
    // The veil carries the name of where you're going, or that page's logo
    veilName.textContent = logo ? '' : target.dataset.nav || brand.textContent;
    logo ? veilLogo.setAttribute('src', logo) : veilLogo.removeAttribute('src');
    // and its color
    veil.style.backgroundColor = getComputedStyle(target).backgroundColor;
    veil.style.color = getComputedStyle(target).color;
    veil.classList.add('on');
    try {
      await sweep('100%', '0%', 520, 'cubic-bezier(.65, 0, .35, 1)');
      history.pushState(null, '', link.hash);
      target.scrollIntoView({ behavior: 'instant' });
      target.focus({ preventScroll: true });
      await new Promise(done => setTimeout(done, 260));
      await sweep('0%', '-100%', 620, 'cubic-bezier(.65, 0, .35, 1)');
    } finally {
      veil.getAnimations().forEach(a => a.cancel());
      veil.classList.remove('on');
      moving = false;
    }
  });

  /* ---------- The name: each letter drops in on its own, and hops when you touch it ---------- */
  const title = $('.hero h1');
  title.setAttribute('aria-label', brand.textContent);
  let count = 0;
  $$('span', title).forEach(word => {
    word.replaceChildren(...[...word.textContent].map(character => {
      const letter = document.createElement('i');
      letter.textContent = character;
      letter.setAttribute('aria-hidden', 'true');
      letter.style.setProperty('--n', count++);
      if (!still) letter.addEventListener('pointerenter', () => {
        const lean = Math.random() < .5 ? -10 : 10;
        letter.animate([{ translate: '0 0', rotate: '0deg', easing: 'ease-out' },
          { translate: '0 -.22em', rotate: `${lean}deg`, color: '#cfae74', offset: .4, easing: 'cubic-bezier(.3, 1.6, .5, 1)' },
          { translate: '0 0', rotate: '0deg' }], 650);
      });
      return letter;
    }));
  });

  /* ---------- Content settles into place the first time you reach it ---------- */
  if (!still) {
    // Each section's headings, paragraphs and list items. The logo has its own animation.
    const blocks = sections.flatMap(section => [...section.children].filter(el => !el.matches('.logo'))
      .flatMap(el => el.matches('div, ul') ? [...el.children] : el));
    const arrive = new IntersectionObserver(entries => {
      const wait = veil.classList.contains('on') ? 520 : 0; // let the menu's sweep clear first
      entries.filter(e => e.isIntersecting).forEach((e, i) => {
        e.target.style.transitionDelay = `${wait + Math.min(i, 4) * 80}ms`;
        e.target.classList.add('in');
        arrive.unobserve(e.target);
      });
    }, { rootMargin: '0px 0px -40px 0px' });
    blocks.forEach(el => { el.classList.add('reveal'); arrive.observe(el); });
  }

  /* ---------- Follow the scroll ---------- */
  let waiting = false;
  const heroText = $('.hero-text');
  function follow() {
    waiting = false;
    nav.classList.toggle('scrolled', scrollY > 30);
    // The opening words fade as you leave them
    if (!still) heroText.style.opacity = 1 - Math.min(1, Math.max(0, scrollY - innerHeight * .15) / (innerHeight * .6));
    nav.classList.toggle('past', scrollY > innerHeight * .65);
    let current = -1;
    sections.forEach((s, i) => { if (s.getBoundingClientRect().top < innerHeight * .4) current = i; });
    if (scrollY + innerHeight >= root.scrollHeight - 4) current = sections.length - 1;
    links.forEach((a, i) => i === current ? a.setAttribute('aria-current', 'true') : a.removeAttribute('aria-current'));
  }
  const queue = () => { if (!waiting) { waiting = true; requestAnimationFrame(follow); } };
  addEventListener('scroll', queue, { passive: true });
  // Phones resize the page whenever the address bar slides away; only a new width matters here
  let width = innerWidth;
  addEventListener('resize', () => {
    if (innerWidth !== width) { width = innerWidth; fit(); }
    queue();
  });
  fit();
  follow();
  document.fonts.ready.then(fit);
})();
