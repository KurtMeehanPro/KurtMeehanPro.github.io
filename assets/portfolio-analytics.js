(function () {
  'use strict';

  // Only the deployed portfolio sends analytics; previews and local tests do not.
  const endpoint = 'https://km-analytics.kurt-meehan-pro.workers.dev/project-event';
  if (location.origin !== 'https://kurtmeehanpro.github.io') return;
  const page = ['/', '/index.html'].includes(location.pathname) ? 'splash'
    : location.pathname === '/projects.html' ? 'projects' : null;
  if (!page) return;

  function report(event) {
    // Reporting is best effort; never prevent or delay navigation or playback.
    try {
      fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=UTF-8' },
        body: JSON.stringify({ project: 'portfolio', page, event }),
        credentials: 'omit',
        referrerPolicy: 'no-referrer',
        keepalive: true
      }).catch(() => {});
    } catch {
      // Analytics unavailable. The site continues normally.
    }
  }

  function trackLink(link, event, { trustedOnly = false } = {}) {
    if (!link) return;
    const track = e => {
      if (e.defaultPrevented || (trustedOnly && !e.isTrusted)) return;
      if ((e.type === 'click' && e.button === 0) ||
          (e.type === 'auxclick' && e.button === 1)) report(event);
    };
    link.addEventListener('click', track);
    link.addEventListener('auxclick', track);
  }

  window.addEventListener('pageshow', () => report('page_view'));

  if (page === 'splash') {
    trackLink(document.querySelector('main a'), 'projects_click');
    return;
  }

  trackLink(document.querySelector('#game-cards a[href="/little-updraft/"]'),
    'little_updraft_click');
  trackLink(document.querySelector('#game-cards a[href="/survive-titanic/"]'),
    'survive_titanic_click');
  trackLink(document.querySelector('#game-cards a[href="/dots-and-dashes/"]'),
    'dots_and_dashes_click', { trustedOnly: true });
  trackLink(document.querySelector('section[aria-labelledby="code-label"] a[href="https://github.com/KurtMeehanPro"]'),
    'code_click');

  // Only the player's confirmed first Play action emits filmstart. Safari
  // can fire native media events on history restoration, even while paused.
  const film = document.querySelector('.film video');
  if (film) {
    film.addEventListener('filmstart', () => report('russian_nesting_dolls_click'));
    trackLink(film.querySelector('a'), 'russian_nesting_dolls_click');
  }
  // A future approved YouTube link can use this same outbound-click event.
  trackLink(document.querySelector('.film a[data-film-link]'),
    'russian_nesting_dolls_click');
})();
