(function () {
  'use strict';

  // Native controls and the MP4 link are the fallback if enhancement is unavailable.
  const film = document.querySelector('.film video');
  const button = document.querySelector('.film-play');
  if (!button || typeof film?.play !== 'function') return;
  const card = film.closest('.film');
  const label = button.querySelector('span');
  let view = 'loading';
  let started = false;
  let pending = null;

  function available() {
    return view !== 'away' && !document.hidden && !card.hidden;
  }

  function stopUnrequestedPlayback() {
    if (!film.paused && (card.hidden || view === 'away' || (!started && !pending))) film.pause();
  }

  function cancel(failed = false) {
    pending = null;
    button.removeAttribute('aria-busy');
    label.textContent = failed ? 'Retry' : 'Play';
    button.setAttribute('aria-label', label.textContent + ' Russian Nesting Dolls');
    stopUnrequestedPlayback();
  }

  function reset() {
    started = false;
    cancel();
    film.tabIndex = -1;
    film.controls = false;
    film.inert = true;
    button.hidden = false;
  }

  function showControls() {
    started = true;
    pending = null;
    button.removeAttribute('aria-busy');
    film.controls = true;
    film.inert = false;
    film.tabIndex = 0;
    if (document.activeElement === button) film.focus({ preventScroll: true });
    button.hidden = true;
  }

  button.addEventListener('click', async event => {
    if (!event.isTrusted || event.defaultPrevented || started || pending || !available()) return;

    // Each attempt has a unique identity so a late reply cannot affect a newer view or retry.
    const attempt = {};
    pending = attempt;
    button.setAttribute('aria-busy', 'true');
    label.textContent = 'Starting…';
    try {
      if (film.error) film.load();
      if (film.currentTime) film.currentTime = 0;
      const playing = film.play(); // Stay in the button's native click activation.
      if (!playing || typeof playing.then !== 'function') {
        showControls(); // Legacy playback cannot be confirmed.
        return;
      }
      await playing;
    } catch {
      if (pending === attempt) cancel(true);
      return;
    }
    if (pending !== attempt) return stopUnrequestedPlayback();
    if (!available() || film.paused || film.ended || film.error) return cancel(!!film.error);
    showControls();
    film.dispatchEvent(new Event('filmstart'));
  });

  // Block automatic restarts while the first action is still required.
  for (const type of ['play', 'playing']) film.addEventListener(type, stopUnrequestedPlayback);
  // Notifications from a cancelled request may arrive during its replacement.
  film.addEventListener('pause', () => { if (pending && film.paused) cancel(); });
  film.addEventListener('error', () => { if (pending && film.error) cancel(true); });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && pending) cancel();
  });
  for (const filter of document.querySelectorAll('#game-filters button[data-filter]')) {
    filter.addEventListener('click', () => { if (card.hidden && pending) cancel(); });
  }

  window.addEventListener('pagehide', () => {
    view = 'away';
    reset();
  });
  window.addEventListener('pageshow', event => {
    // Initial pageshow can arrive after a real click on this same page.
    const returning = view !== 'loading' || event.persisted;
    view = 'shown';
    if (returning) reset();
    else stopUnrequestedPlayback();
  });

  // A slow script can load after native playback has already started. Leave
  // that unmeasured fallback alone on a fresh navigation or reload, never on Back.
  if (!film.paused && ['navigate', 'reload'].includes(performance.getEntriesByType?.('navigation')[0]?.type)) {
    showControls();
  } else {
    reset();
  }
})();
