// The parent opener owns reveal timing; text never flashes over a blank load.
(() => {
  if (window.parent === window) return;
  document.documentElement.classList.add('awaiting-open');
  const root = document.documentElement;
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  let ready = false;
  let preparing = false;
  let curtainTimer = null;
  const notify = () =>
    window.parent.postMessage(
      { type: 'acta:interior-ready' },
      window.location.origin,
    );
  function measureCurtain() {
    const height = document.querySelector('.hero-stage')?.clientHeight;
    if (height && root.clientHeight) {
      root.style.setProperty(
        '--curtain-closed-y',
        String(Math.min(1, root.clientHeight / height)),
      );
    }
  }
  function finishCurtain() {
    const wasOpening = root.classList.contains('curtain-opening');
    window.clearTimeout(curtainTimer);
    curtainTimer = null;
    root.classList.remove('awaiting-open', 'curtain-opening');
    if (wasOpening)
      window.parent.postMessage(
        { type: 'acta:curtain-complete' },
        window.location.origin,
      );
  }
  function openCurtain() {
    if (!root.classList.contains('awaiting-open')) return;
    measureCurtain();
    root.classList.remove('awaiting-open');
    if (reducedMotion.matches) return;
    root.classList.add('curtain-opening');
    curtainTimer = window.setTimeout(finishCurtain, 2100);
  }
  function prepare() {
    if (ready) {
      notify();
      return;
    }
    if (preparing) return;
    const cover = document.querySelector('.hero-stage > img');
    if (!cover) return;
    observer.disconnect();
    preparing = true;
    const velvet = new Image();
    velvet.src = '../motion/curtain-velvet-v1.webp';
    Promise.allSettled([
      cover.decode(),
      velvet.decode(),
      document.fonts.load(
        '400 48px "Maison Script"',
        'Đại tiệc 7 năm Nguyễn Phương Duy',
      ),
      document.fonts.load('400 14px Alice', 'Kính mời Quý Cổ đông'),
      document.fonts.ready,
    ]).then(() => {
      ready = true;
      measureCurtain();
      notify();
    });
  }
  const observer = new MutationObserver(() => {
    if (document.querySelector('.hero-stage > img')) {
      observer.disconnect();
      prepare();
    }
  });
  observer.observe(document.documentElement, {
    childList: true,
    subtree: true,
  });
  window.addEventListener('message', (event) => {
    if (
      event.origin !== window.location.origin ||
      event.source !== window.parent
    )
      return;
    if (event.data?.type === 'acta:prepare') prepare();
    if (event.data?.type === 'acta:opening-complete') openCurtain();
    if (event.data?.type === 'acta:finish-curtain') finishCurtain();
    if (event.data?.type === 'acta:reset') {
      window.clearTimeout(curtainTimer);
      curtainTimer = null;
      root.classList.remove('curtain-opening');
      root.classList.add('awaiting-open');
      window.scrollTo({ top: 0, behavior: 'instant' });
      measureCurtain();
    }
  });
  document.addEventListener('animationend', (event) => {
    if (
      event.target.classList?.contains('hero-curtain-left') &&
      event.animationName === 'hero-curtain-left'
    )
      finishCurtain();
  });
  window.addEventListener('resize', () => {
    if (root.classList.contains('awaiting-open')) measureCurtain();
  });
  reducedMotion.addEventListener('change', (event) => {
    if (event.matches && root.classList.contains('curtain-opening'))
      finishCurtain();
  });
  prepare();
})();
