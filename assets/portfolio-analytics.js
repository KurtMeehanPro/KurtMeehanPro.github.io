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

  function trackLink(link, event) {
    if (!link) return;
    const track = e => {
      if (e.defaultPrevented) return;
      if ((e.type === 'click' && e.button === 0) ||
          (e.type === 'auxclick' && e.button === 1)) report(event);
    };
    link.addEventListener('click', track);
    link.addEventListener('auxclick', track);
  }

  let filmStarted = false;
  window.addEventListener('pageshow', () => {
    filmStarted = false;
    report('page_view');
  });

  if (page === 'splash') {
    trackLink(document.querySelector('main a'), 'projects_click');
    return;
  }

  trackLink(document.querySelector('#game-cards a[href="/little-updraft/"]'),
    'little_updraft_click');
  trackLink(document.querySelector('#game-cards a[href="/survive-titanic/"]'),
    'survive_titanic_click');

  // For the existing embedded film, count the first playback that actually
  // starts in each page view, not buffering, pause/resume or filter changes.
  const film = document.querySelector('.film video');
  if (film) {
    film.addEventListener('playing', () => {
      if (filmStarted) return;
      filmStarted = true;
      report('russian_nesting_dolls_click');
    });
    trackLink(film.querySelector('a'), 'russian_nesting_dolls_click');
  }
  // A future approved YouTube link can use this same outbound-click event.
  trackLink(document.querySelector('.film a[data-film-link]'),
    'russian_nesting_dolls_click');
})();
