// Browser inputs for Projects only. Native media events can be trusted even
// when the browser restored playback without any new control activation.
const VIEW = 'page_view', DOLLS = 'russian_nesting_dolls_click';
const UPDRAFT = 'little_updraft_click', TITANIC = 'survive_titanic_click', CODE = 'code_click';
const DOTS = 'dots_and_dashes_click';
const activation = navigator.userActivation;
playButton.hidden = true;
const playLabel = { textContent: 'Play' };
playButton.querySelector = q => q === 'span' ? playLabel : null;
film.closest = q => q === '.film' ? filmCard : null;
Object.assign(film, {
  controls: true, paused: true, ended: false, error: null, currentTime: 0, duration: 20, readyState: 0
});
film.pause = () => {
  paused++;
  if (!film.paused) {
    film.paused = true;
    film.fire('pause');
  }
};
film.load = () => {
  film.pause();
  Object.assign(film, { ended: false, error: null, currentTime: 0, readyState: 0 });
};

// A real promise for each play() call. The test chooses when it settles,
// independently of any play/playing events, including stale events on Back.
const attempts = [];
let playMode = 'normal';
film.play = () => {
  const attempt = {};
  attempts.push(attempt);
  if (playMode === 'throw') throw Error('blocked');
  if (film.ended) film.currentTime = 0;
  film.ended = film.paused = false;
  if (playMode === 'legacy') return;
  return new Promise((resolve, reject) => Object.assign(attempt, { resolve, reject }));
};

// Check deltas so a false positive on Back cannot hide a missed next start.
const discrepancies = [];
function phase(label, ...want) {
  const got = requests.splice(0).map(validateRequest);
  if (JSON.stringify(got) !== JSON.stringify(want))
    discrepancies.push(label + ': expected ' + JSON.stringify(want) + ', got ' + JSON.stringify(got));
}

function visible(on) {
  document.hidden = !on;
  document.visibilityState = on ? 'visible' : 'hidden';
  document.fire('visibilitychange');
}

function show(persisted) {
  if (persisted) visible(true);
  window.fire('pageshow', { persisted });
}

function leave(persisted, link = little, event = UPDRAFT) {
  activation.isActive = activation.hasBeenActive = true;
  assert(!link.fire('click').defaultPrevented, 'navigation blocked');
  phase('leave Projects', event);
  activation.isActive = false;
  window.fire('pagehide', { persisted });
  visible(false);
}

function ready() {
  assert(!playButton.hidden && !playButton.disabled && !film.controls, 'Play unavailable');
  assert(playButton.attrs['aria-busy'] !== 'true', 'Play still busy');
}

function press(kind) {
  ready();
  const before = attempts.length;
  // Buttons receive trusted clicks without preceding pointer/key events.
  // Keyboard and accessibility clicks can be non-primary or lack pointer data.
  const keyboard = kind === 'keyboard';
  activation.isActive = kind !== 'assistive';
  if (keyboard || kind === 'assistive') playButton.focus();
  const click = keyboard ? { detail: 0, isPrimary: false, pointerType: '' }
    : kind === 'assistive' ? { detail: 0 } : { detail: 1, pointerType: kind, isPrimary: true };
  playButton.fire('click', click);
  activation.isActive = false;
  assert(attempts.length === before + 1, 'click must call play() once synchronously');
  phase('request before start');
  return attempts[before];
}

function requestPlay() {
  film.ended = film.paused = false;
  film.fire('play');
}

function playing() {
  film.readyState = 4;
  film.fire('playing');
}

async function succeed(attempt, events = [DOLLS]) {
  const focused = document.activeElement === playButton;
  playing();
  phase('playing alone cannot confirm this request');
  attempt.resolve();
  await Promise.resolve();
  phase('first deliberate start', ...events);
  assert(!film.paused && playButton.hidden && film.controls && !film.inert, 'native controls unavailable');
  if (focused) assert(document.activeElement === film, 'focus stranded on hidden Play');
}

async function deliberateStart(kind, events) {
  const attempt = press(kind);
  film.fire('play');
  film.fire('waiting');
  phase('request still buffering');
  await succeed(attempt, events);
}

function fullscreen(on) {
  document.fullscreenElement = on ? film : null;
  film.webkitDisplayingFullscreen = on;
  document.fire('fullscreenchange');
  film.fire(on ? 'webkitbeginfullscreen' : 'webkitendfullscreen');
}

function finish() {
  film.currentTime = film.duration;
  film.ended = true;
  film.pause();
  film.fire('ended');
}

function selectFilter(name) {
  buttonList.find(b => b.dataset.filter === name).fire('click');
  for (const b of buttonList)
    assert(b.attrs['aria-pressed'] === String(b.dataset.filter === name), 'pressed state: ' + name);
}

async function betaFilter() {
  show(false); phase('entry', VIEW);
  await deliberateStart('keyboard');
  const check = (name, ...visibleCards) => {
    selectFilter(name);
    for (const card of [little, titanic, dots, filmCard])
      assert(card.hidden === !visibleCards.includes(card), name + ': ' + card.dataset.category);
    phase('filter ' + name);
  };
  check('beta', titanic, dots);
  assert(film.paused, 'Beta must pause the film');
  for (const [type, options] of [['click', {detail: 1}], ['click', {detail: 0}], ['auxclick', {button: 1}]])
    assert(!dots.fire(type, options).defaultPrevented, 'Dots navigation blocked');
  phase('Dots from Beta', DOTS, DOTS, DOTS);
  titanic.fire('click'); phase('Titanic still tracked', TITANIC);
  check('education', dots);
  check('ai', titanic);
  check('arcade', little);
  check('videos', filmCard);
  check('beta', titanic, dots);
  check('all', little, titanic, dots, filmCard);
  assert(film.paused, 'showing the film must not restart it');
}

function sameView() {
  film.currentTime = 5;
  film.fire('waiting'); playing();
  fullscreen(true);
  film.pause(); requestPlay(); playing();
  fullscreen(false);
  const before = paused;
  selectFilter('arcade');
  assert(filmCard.hidden && film.paused && paused === before + 1, 'filter must pause hidden video');
  requestPlay(); playing();
  assert(film.paused, 'a hidden film must stay paused');
  selectFilter('videos');
  assert(!filmCard.hidden && little.hidden && titanic.hidden, 'video filter');
  requestPlay(); playing();
  finish();
  requestPlay(); playing();
  assert(!film.paused && film.controls && playButton.hidden, 'native replay blocked');
  phase('buffer, fullscreen, resume, filter and replay');
}

async function back(cached, noise) {
  // A cache hit reuses listeners and state. A miss starts a separate JSC
  // execution with back_forward timing and pageshow.persisted === false.
  if (cached) {
    show(false); phase('original view', VIEW);
    await deliberateStart('mouse');
    fullscreen(true); finish(); fullscreen(false);
    phase('finish before leaving');
    leave(true);
  }
  if (noise === 'before-show') {
    playing();
    phase('queued playing before pageshow');
  }
  show(cached);
  phase('Back', VIEW);
  film.fire('loadedmetadata');
  film.fire('canplay');
  if (noise === 'playing') playing();
  if (noise === 'restore') { requestPlay(); playing(); }
  phase('restored media without input');
  assert(film.paused, 'unexpected playback on Back');
  await deliberateStart(cached ? 'keyboard' : 'touch');
  sameView();
}

async function unrelatedInput() {
  show(false); phase('entry', VIEW);
  leave(true);
  show(true); phase('Back', VIEW);
  activation.isActive = true;
  selectFilter('videos');
  playing();
  phase('filter plus stale media');
  film.fire('pointerdown', { pointerType: 'mouse', isPrimary: true });
  film.fire('keydown', { key: ' ', code: 'Space' });
  film.fire('click');
  requestPlay();
  assert(film.paused, 'unsolicited play was not paused');
  film.paused = false;
  playing();
  assert(film.paused && !attempts.length, 'unsolicited playing was not paused');
  phase('unrelated input and media events');
  activation.isActive = false;
  await deliberateStart('mouse');
}

async function interrupted(outcome) {
  show(false); phase('entry', VIEW);
  const old = press('mouse');
  leave(true);
  playing(); phase('late event while hidden');
  show(true); phase('restored view', VIEW);
  playing(); phase('stale request after Back');
  const current = press('mouse');
  old[outcome]();
  await Promise.resolve();
  phase('old reply during new request');
  await succeed(current);
}

async function otherNavigation() {
  show(false); phase('entry', VIEW);
  await deliberateStart('mouse');
  leave(true, titanic, TITANIC);
  show(true); phase('Back from Titanic', VIEW);
  await deliberateStart('touch');
}

async function semanticClick() {
  show(false); phase('entry', VIEW);
  playButton.fire('click', { isTrusted: false });
  playButton.fire('click', { defaultPrevented: true });
  visible(false); playButton.fire('click'); visible(true);
  selectFilter('arcade'); playButton.fire('click'); selectFilter('videos');
  assert(!attempts.length, 'scripted, prevented or hidden click started playback');
  await deliberateStart('keyboard');
  leave(true); show(true); phase('Back', VIEW);
  delete navigator.userActivation;
  await deliberateStart('assistive');
}

async function doubleClick() {
  show(false); phase('entry', VIEW);
  const pending = press('touch');
  assert(playButton.attrs['aria-busy'] === 'true', 'pending play missing busy state');
  playButton.fire('click', { detail: 2 });
  assert(attempts.length === 1, 'duplicate call while pending');
  phase('duplicate click');
  await succeed(pending);
  playButton.fire('click', { detail: 2 });
  assert(attempts.length === 1, 'duplicate click after start');
}

async function failedPlay(mode) {
  show(false); phase('entry', VIEW);
  playMode = mode;
  const rejected = press('keyboard');
  if (mode === 'reject') {
    film.paused = true;
    rejected.reject(Error('blocked'));
    await Promise.resolve();
  }
  phase('failed playback');
  assert(playLabel.textContent === 'Retry', 'failed play should offer a retry');
  playMode = 'normal';
  await deliberateStart('keyboard');
}

async function cancelPlay(cause) {
  show(false); phase('entry', VIEW);
  const pending = press('mouse');
  if (cause === 'pause') film.pause();
  if (cause === 'filter') selectFilter('arcade');
  if (cause === 'error') { film.error = { code: 3 }; film.fire('error'); }
  if (cause === 'hidden') visible(false);
  if (cause === 'ended') film.ended = true; // Promise wins the race with the queued ended event.
  pending.resolve();
  await Promise.resolve();
  phase('interruption by ' + cause);
  if (cause === 'filter') selectFilter('videos');
  if (cause === 'hidden') visible(true);
  await deliberateStart('touch');
}

function nativeFallback() {
  show(false); phase('entry', VIEW);
  assert(playButton.hidden && film.controls, 'missing script obstructed playback');
  requestPlay(); playing(); phase('native fallback');
  fallback.fire('click'); phase('MP4 link', DOLLS);
}

function legacyPlay() {
  show(false); phase('entry', VIEW);
  playMode = 'legacy';
  press('mouse');
  playing();
  assert(film.controls && playButton.hidden, 'legacy player blocked');
  phase('play() without a promise');
}

function projectLinks() {
  show(false); phase('entry', VIEW);
  for (const [link, name] of [[little, UPDRAFT], [titanic, TITANIC], [dots, DOTS], [codeCard, CODE], [fallback, DOLLS]]) {
    link.fire('click', { defaultPrevented: true });
    link.fire('auxclick', { button: 1, defaultPrevented: true });
    link.fire('click', { button: 1 }); // Middle is counted only on auxclick.
    link.fire('click', { button: 2 });
    link.fire('auxclick', { button: 2 });
    link.fire('contextmenu');
    phase('non-activations');
    for (const [type, options] of [['click', { detail: 1 }], ['click', { detail: 0 }], ['auxclick', { button: 1 }]]) {
      assert(!link.fire(type, options).defaultPrevented, 'link blocked');
      phase('link activation', name);
    }
  }
}

function dotsHistory() {
  show(false); phase('reload', VIEW);
  selectFilter('education');
  dots.fire('click', {isTrusted: false});
  dots.fire('auxclick', {button: 1, isTrusted: false});
  dots.fire('keydown', {key: 'Enter'});
  phase('filter, programmatic clicks and key alone');
  leave(true, dots, DOTS);
  show(true); phase('Back from Dots', VIEW);
  selectFilter('beta');
  selectFilter('all');
  phase('filters after Back');
}

function codeHistory() {
  show(false); phase('reload', VIEW);
  for (const button of buttonList) button.fire('click');
  phase('filters');
  leave(true, codeCard, CODE);
  show(true); phase('Back from Code', VIEW);
  // Forward to the existing destination does not reactivate the card.
  window.fire('pagehide', { persisted: true }); visible(false);
  phase('Forward');
  show(true); phase('second Back', VIEW);
  codeCard.fire('keydown', { key: 'Enter' });
  phase('key alone');
  assert(!codeCard.fire('click', { detail: 0 }).defaultPrevented, 'Code navigation blocked');
  phase('keyboard activation after Back', CODE);
}

async function offline(mode) {
  fail = mode;
  show(false); phase('offline view', VIEW);
  await deliberateStart('mouse');
  assert(!film.paused, 'reporting stopped playback');
  playing(); phase('offline duplicate');
  assert(!titanic.fire('click').defaultPrevented, 'offline navigation blocked');
  phase('offline card', TITANIC);
  assert(!dots.fire('click').defaultPrevented, 'offline Dots navigation blocked');
  phase('offline Dots card', DOTS);
  assert(!codeCard.fire('click').defaultPrevented, 'offline Code navigation blocked');
  phase('offline Code card', CODE);
  leave(false);
}

async function gated() {
  show(false);
  little.fire('click'); titanic.fire('click'); dots.fire('click'); codeCard.fire('click'); fallback.fire('click');
  phase('disallowed origin or path');
  await deliberateStart('mouse', []);
}

// Safari's browser timestamps put each paused playing/pause pair just after
// pageshow. Also test pre-show delivery separately in back().
async function historySequence() {
  show(false); phase('entry', VIEW);
  leave(true);
  visible(true);
  activation.isActive = true;  // still active from the link
  window.fire('pageshow', { persisted: true });
  playing(); film.fire('pause');
  phase('never played, Back from Little Updraft', VIEW);
  await deliberateStart('mouse');
  fullscreen(true); finish(); fullscreen(false);
  leave(true, titanic, TITANIC);
  show(true); playing(); film.fire('pause');
  phase('finished, Back from Titanic', VIEW);
  assert(film.paused, 'finished media restarted');
  leave(true, codeCard, CODE);
  show(true); playing(); film.fire('pause');
  phase('finished, Back from Code', VIEW);
  await deliberateStart('keyboard');
  // No link handler, as with browser history or a new URL in the same tab.
  film.currentTime = 8;
  window.fire('pagehide', { persisted: true });
  assert(film.paused, 'playing film left running on navigation');
  requestPlay(); playing();
  assert(film.paused, 'unsolicited playback while away');
  show(true); requestPlay(); playing();
  phase('arbitrary navigation, automatic restart', VIEW);
  assert(film.paused, 'unsolicited playback after return');
  await deliberateStart('touch');
  assert(film.currentTime === 0, 'new view should start at the beginning');
}

async function earlyStart() {
  const early = press('keyboard');
  show(false); phase('initial pageshow while buffering', VIEW);
  await succeed(early);
  sameView();
}

async function lateNotifications() {
  show(false); phase('entry', VIEW);
  const old = press('mouse');
  film.pause();
  const retry = press('keyboard');
  // The queued notifications no longer describe the live media state.
  film.fire('pause'); film.fire('error');
  old.reject(Error('previous request aborted'));
  await Promise.resolve();
  phase('stale events');
  await succeed(retry);
}

async function filterRace() {
  show(false); phase('entry', VIEW);
  const stale = press('touch');
  // Simulate a pending play request still paused when the card is hidden.
  film.paused = true;
  selectFilter('arcade');
  selectFilter('videos');
  film.paused = false;
  stale.resolve();
  await Promise.resolve();
  assert(film.paused, 'late resolution restarted filtered playback');
  phase('filter changed twice');
  await deliberateStart('mouse');
}

async function newViewWhilePending() {
  show(false); phase('entry', VIEW);
  const stale = press('mouse');
  show(true); phase('new view', VIEW);
  stale.resolve();
  await Promise.resolve();
  phase('old promise after pageshow');
  await deliberateStart('assistive');
}

async function lateScript(history) {
  show(false); phase('entry', VIEW);
  if (history) {
    ready();
    assert(film.paused, 'fresh Back document kept restored playback');
    await deliberateStart('touch');
  } else {
    assert(!film.paused && film.controls && playButton.hidden, 'interrupted native fallback');
    playing(); phase('no confirmation of fallback start');
  }
}
