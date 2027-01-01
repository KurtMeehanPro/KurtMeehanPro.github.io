"""Run the site's actual inline and shared entry scripts with fake browser I/O."""
import json
import subprocess
import tempfile
from html.parser import HTMLParser
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SENDER = 'assets/portfolio-analytics.js'
PLAYER = 'assets/film-player.js'
JSC = Path('/System/Library/Frameworks/JavaScriptCore.framework/Versions/A/Helpers/jsc')


class Page(HTMLParser):
    def __init__(self, path):
        super().__init__()
        self.scripts = []
        self.tags = []
        self.section = None
        self.code_links = []
        self.active = None
        self.feed(path.read_text())

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        self.tags.append((tag, attrs))
        if tag == 'section':
            self.section = attrs.get('aria-labelledby')
        if tag == 'a' and self.section == 'code-label':
            self.code_links.append(attrs)
        if tag == 'script':
            self.active = attrs
            if 'src' in attrs:
                src = attrs['src'].split('?', 1)[0]
                assert src in (SENDER, PLAYER) and 'defer' in attrs and 'async' not in attrs
                self.scripts.append((src, (ROOT / src).read_text()))
            else:
                self.scripts.append(('', ''))

    def handle_endtag(self, tag):
        if tag == 'section':
            self.section = None
        if tag == 'script':
            self.active = None

    def handle_data(self, data):
        if self.active is not None and 'src' not in self.active:
            self.scripts[-1] = ('', self.scripts[-1][1] + data)


harness = r"""
function assert(b,m) { if (!b) throw Error(m); }
class Event {
  constructor(type) {this.type=type;this.isTrusted=false;}
}
class Target {
  constructor() {this.listeners={};this.hidden=false;this.dataset={};this.attrs={};}
  addEventListener(k,fn) {(this.listeners[k]??=[]).push(fn);}
  fire(type,options={}) {
    const e={type,target:this,currentTarget:this,isTrusted:true,button:0,defaultPrevented:false,
             preventDefault(){this.defaultPrevented=true;},...options};
    for (const fn of this.listeners[type]||[]) fn(e);
    return e;
  }
  dispatchEvent(e) {return !this.fire(e.type,e).defaultPrevented;}
  setAttribute(k,v) {this.attrs[k]=String(v);}
  removeAttribute(k) {delete this.attrs[k];}
  focus() {document.activeElement=this;}
}
let splashLink = new Target(), hint = new Target(), little = new Target(),
    titanic = new Target(), dots = new Target(), codeCard = new Target(), film = new Target(), fallback = new Target(),
    filmCard = new Target(), playButton = new Target(), filterMock=new Target(), buttonList=[];
let paused=0;
film.querySelector=(q)=>q==='a'?fallback:null;
splashLink.querySelector=(q)=>q==='.click-hint'?hint:null;
for (const [card,category] of [[little,'arcade'],[titanic,'ai'],[dots,'education'],[filmCard,'videos']]) {
  card.dataset.category=category;
  card.querySelector=(q)=>q==='video'&&card===filmCard?film:null;
}
titanic.dataset.status=dots.dataset.status='beta';
for (const filter of ['all','arcade','ai','education','videos','beta']) {
  const b=new Target();b.dataset.filter=filter;buttonList.push(b);
}
filterMock.hidden=true; filterMock.querySelectorAll=()=>buttonList;
globalThis.window=new Target();
globalThis.location={origin:ORIGIN,pathname:PATH};
globalThis.navigator={userActivation:{isActive:false,hasBeenActive:false}};
globalThis.performance??={};
performance.getEntriesByType=k=>k==='navigation'?[{type:NAV}]:[];
Object.assign(window,{navigator,performance,location});
globalThis.document=window.document=Object.assign(new Target(),{
  visibilityState:'visible',
  querySelector(q) {
    return ({
      'main a':splashLink,
      '#game-cards a[href="/little-updraft/"]':little,
      '#game-cards a[href="/survive-titanic/"]':titanic,
      '#game-cards a[href="/dots-and-dashes/"]':dots,
      'section[aria-labelledby="code-label"] a[href="https://github.com/KurtMeehanPro"]':codeCard,
      '.film video':film,
      '.film-play':playButton,
      '.film a[data-film-link]':null
    })[q]||null;
  },
  querySelectorAll(q){
    if (q==='#game-filters button[data-filter]') return buttonList;
    assert(q==='#game-cards [data-category]','selector');return [little,titanic,dots,filmCard];
  },
  getElementById(q){assert(q==='game-filters','filter id');return filterMock;}
});
let requests=[], fail='none', timer, clearCount=0;
const forbidden=[];
for (const [object, key] of [[document,'cookie'], [window,'localStorage'], [window,'sessionStorage'],
     [globalThis,'localStorage'], [globalThis,'sessionStorage'], [window,'indexedDB'], [globalThis,'indexedDB']]) {
  const deny=()=>{forbidden.push(key); throw Error(key);};
  Object.defineProperty(object,key,{get:deny,set:deny});
}
navigator.sendBeacon=()=>{forbidden.push('sendBeacon');return false;};
globalThis.setTimeout=(fn,ms)=>{assert(ms===2500,'hint time changed');timer=fn;return 1;};
globalThis.clearTimeout=()=>{timer=null;clearCount++;};
globalThis.fetch=window.fetch=(url,opts)=>{
  requests.push({url,opts});
  if(fail==='throw') throw Error('offline');
  if(fail==='reject') return Promise.reject(Error('offline'));
  return Promise.resolve({});
};
// Validate captured requests outside the sender's best-effort try/catch.
// Otherwise the sender can swallow a failed assertion, even in a silent test.
function validateRequest({url,opts}) {
  assert(url==='https://km-analytics.kurt-meehan-pro.workers.dev/project-event','endpoint');
  assert(Object.keys(opts).sort().join(',')==='body,credentials,headers,keepalive,method,referrerPolicy','unexpected fetch options');
  assert(opts.method==='POST'&&opts.credentials==='omit'&&opts.keepalive===true&&opts.referrerPolicy==='no-referrer','privacy options');
  assert(Object.keys(opts.headers).join(',')==='Content-Type','unexpected request headers');
  assert(opts.headers['Content-Type']==='text/plain;charset=UTF-8','content type');
  const body=JSON.parse(opts.body);
  assert(Object.keys(body).sort().join(',')==='event,page,project','unexpected analytics payload');
  assert(body.project==='portfolio','project');
  assert(body.page===(PATH==='/projects.html'?'projects':'splash'),'page');
  return body.event;
}
function expect(...expected) {
  const events=requests.map(validateRequest);
  assert(JSON.stringify(events)===JSON.stringify(expected),JSON.stringify(events));
}
let completed = false;
const failures = [];
setUnhandledRejectionCallback((promise,error) => failures.push(error));
"""

splash = r"""
expect(); window.fire('pageshow'); expect('page_view');
assert(hint.hidden&&timer,'splash timer'); timer(); assert(!hint.hidden,'hint visible');
let click=splashLink.fire('click');assert(!click.defaultPrevented,'navigation blocked');
assert(hint.hidden,'click hides hint');expect('page_view','projects_click');
splashLink.fire('click',{detail:0}); // keyboard
splashLink.fire('auxclick',{button:1});
splashLink.fire('auxclick',{button:2});
splashLink.fire('click',{defaultPrevented:true});
expect('page_view','projects_click','projects_click','projects_click');
window.fire('pagehide',{persisted:true}); window.fire('pageshow',{persisted:true});
expect('page_view','projects_click','projects_click','projects_click','page_view');
fail='throw';splashLink.fire('click');fail='reject';splashLink.fire('click');
expect('page_view','projects_click','projects_click','projects_click','page_view','projects_click','projects_click');
"""

film_cases = (ROOT / 'tests/portfolio_film.js').read_text()
projects = r"""
expect(); assert(!filterMock.hidden,'filters exposed');
show(false); phase('fresh view', VIEW);
film.fire('loadedmetadata'); film.fire('canplay');
phase('no autoplay');
await deliberateStart('mouse');
sameView();
selectFilter('all');
leave(false); phase('old document discarded');
"""


def run(page, origin, path, scenario, navigation='navigate', omit=None, before=''):
    doc = Page(ROOT / page)
    is_projects = page == 'projects.html'
    # Deferred scripts execute in markup order after the inline filter/hint script.
    assert [src for src, _ in doc.scripts] == ([SENDER, PLAYER, ''] if is_projects else [SENDER, ''])
    scripts = [source for src, source in sorted(doc.scripts, key=lambda pair: bool(pair[0])) if src != omit]
    with tempfile.TemporaryDirectory() as tmp:
        js = Path(tmp) / 'entry.js'
        js.write_text(f'const ORIGIN={json.dumps(origin)},PATH={json.dumps(path)},NAV={json.dumps(navigation)};\n'
                      + harness + (film_cases if is_projects else '') + '\n' + before + '\n'
                      + '\n'.join(scripts) + '\n(async () => {\n' + scenario
                      + ('\nphase("unexpected extra reports"); assert(!discrepancies.length, discrepancies.join("; "));'
                         if is_projects else '')
                      + r"""
})().then(() => completed = true, error => failures.push(error));
drainMicrotasks();
if (failures.length) throw failures[0];
assert(completed, 'test did not finish');
assert(!forbidden.length, 'unexpected tracking: ' + forbidden);
""")
        return subprocess.run([str(JSC), str(js)], capture_output=True, text=True)


assert JSC.exists(), 'macOS JavaScriptCore command line tool unavailable'
site = 'https://kurtmeehanpro.github.io'
local = 'http://localhost:8000'
doc = Page(ROOT / 'projects.html')
filters = [a for t,a in doc.tags if t=='button' and 'data-filter' in a]
assert sorted(a['data-filter'] for a in filters) == ['ai','all','arcade','beta','education','videos']
for a in filters:
    assert a['aria-controls']=='game-cards' and a['type']=='button'
    assert a['aria-pressed']==('true' if a['data-filter']=='all' else 'false')
assert {(a.get('href'),a['data-category'],a.get('data-status')) for t,a in doc.tags if 'data-category' in a} == {
    ('/little-updraft/', 'arcade', None),
    ('/survive-titanic/', 'ai', 'beta'),
    ('/dots-and-dashes/', 'education', 'beta'),
    (None, 'videos', None),
}
badges = [a for t,a in doc.tags if t=='img' and 'beta-badge' in a.get('class','').split()]
assert len(badges)==2 and all(a['alt']=='Beta' and (ROOT / a['src']).is_file() for a in badges)
tapper = next(i for i,(t,a) in enumerate(doc.tags) if t=='a' and a.get('href')=='/dots-and-dashes/')
picture, motion, still = doc.tags[tapper+1:tapper+4]
assert picture[0]=='picture' and 'art' in picture[1]['class'].split()
assert motion[0]=='source' and motion[1]['type']=='image/gif'
assert motion[1]['media']=='(prefers-reduced-motion: no-preference)' and motion[1]['srcset']=='assets/j48.gif'
assert still[0]=='img' and still[1]['alt']=='' and still[1]['src']=='assets/j48.webp'
assert (ROOT / motion[1]['srcset']).read_bytes()[:6] == b'GIF89a'
assert (ROOT / still[1]['src']).read_bytes()[8:12] == b'WEBP'
assert any(t=='footer' and a.get('class')=='analytics-notice' for t,a in doc.tags)
assert not any(t=='footer' for t,a in Page(ROOT/'index.html').tags)
assert any(t=='a' and a.get('href')=='assets/videos/russian-nesting-dolls/film.mp4' for t,a in doc.tags)
assert next(a['src'] for t,a in doc.tags if t=='script' and 'src' in a) == SENDER + '?v=20'
video, = [a for t,a in doc.tags if t=='video']
assert video['src']=='assets/videos/russian-nesting-dolls/film.mp4'
assert video['poster']=='assets/videos/russian-nesting-dolls/poster.jpg'
assert 'controls' in video and 'playsinline' in video and 'autoplay' not in video and video['preload']=='none'
play, = [a for t,a in doc.tags if t=='button' and 'film-play' in a.get('class','').split()]
assert play['type']=='button' and 'hidden' in play and play['aria-label']=='Play Russian Nesting Dolls'
assert play['aria-controls'] == video['id']
code_card, = doc.code_links
assert code_card['href'] == 'https://github.com/KurtMeehanPro'
assert 'game' in code_card['class'].split() and 'target' not in code_card
assert any(t=='script' and a.get('src')==SENDER+'?v=20' for t,a in Page(ROOT/'index.html').tags)

# Each case gets a fresh JS global scope. Only cache hits reuse the original
# document. Collect all failures so a false positive cannot mask a missed play.
cases = {
    'splash': ('index.html', site, '/', splash),
    'splash alias': ('index.html', site, '/index.html', splash),
    'local splash': ('index.html', local, '/', "window.fire('pageshow'); splashLink.fire('click'); expect();"),
    'local projects': ('projects.html', local, '/projects.html', 'await gated();'),
    'wrong protocol': ('projects.html', site.replace('https:', 'http:'), '/projects.html', 'await gated();'),
    'lookalike origin': ('projects.html', site + '.invalid', '/projects.html', 'await gated();'),
    'unrelated path': ('projects.html', site, '/unrelated.html', 'await gated();'),
}
entry = ('projects.html', site, '/projects.html')
cases['fresh reload'] = (*entry, projects, 'reload')
cases['unrelated activation on Back'] = (*entry, 'await unrelatedInput();')
cases['Dots activations and history'] = (*entry, 'dotsHistory();', 'reload')
cases['Beta and Education filters across categories'] = (*entry, 'await betaFilter();')
cases['card and fallback links'] = (*entry, 'projectLinks();')
cases['Code on reload, filtering and history'] = (*entry, 'codeHistory();', 'reload')
cases['interrupted start'] = (*entry, "await interrupted('resolve');")
cases['late rejection after Back'] = (*entry, "await interrupted('reject');")
for mode in ('throw', 'reject'):
    cases[f'offline {mode}'] = (*entry, f"await offline('{mode}');")
    cases[f'play {mode} and retry'] = (*entry, f"await failedPlay('{mode}');")
cases['keyboard and assistive activation'] = (*entry, 'await semanticClick();')
cases['pending double click'] = (*entry, 'await doubleClick();')
cases['native controls without player'] = (*entry, 'nativeFallback();', 'navigate', PLAYER)
cases['player without analytics'] = (*entry, 'await gated();', 'navigate', SENDER)
cases['legacy play without promise'] = (*entry, 'legacyPlay();')
cases['Back from Titanic'] = (*entry, 'await otherNavigation();')
cases['Safari order and arbitrary navigation'] = (*entry, 'await historySequence();')
cases['click before initial pageshow'] = (*entry, 'await earlyStart();')
cases['late pause and error during retry'] = (*entry, 'await lateNotifications();')
cases['filter before unpause'] = (*entry, 'await filterRace();')
cases['new pageshow while pending'] = (*entry, 'await newViewWhilePending();')
cases['late script on fresh visit'] = (*entry, 'await lateScript(false);', 'navigate', None, 'film.paused = false;')
cases['late script on reload'] = (*entry, 'await lateScript(false);', 'reload', None, 'film.paused = false;')
cases['late script on Back'] = (*entry, 'await lateScript(true);', 'back_forward', None, 'film.paused = false;')
for cause in ('pause', 'filter', 'error', 'hidden', 'ended'):
    cases[f'interrupt by {cause}'] = (*entry, f"await cancelPlay('{cause}');")
for cached in (True, False):
    kind = 'cached' if cached else 'new document'
    for noise in ('none', 'playing', 'restore', 'before-show'):
        cases[f'Back ({kind}, {noise})'] = (
            *entry, f"await back({json.dumps(cached)}, '{noise}');", 'navigate' if cached else 'back_forward')

failed = 0
for label, args in cases.items():
    result = run(*args)
    if result.returncode:
        failed += 1
        details = (result.stdout + result.stderr).strip().replace(str(ROOT), '.')
        print(f'FAIL {label}: {details.splitlines()[0] if details else result.returncode}')
    else:
        print(f'PASS {label}')
print(f'{len(cases)-failed} passed, {failed} failed ({len(cases)} mocked entry executions)')
if failed:
    raise SystemExit(1)
