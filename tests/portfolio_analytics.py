"""Run the site's actual inline and shared entry scripts with fake browser I/O."""
import json
import subprocess
import tempfile
from html.parser import HTMLParser
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
JSC = Path('/System/Library/Frameworks/JavaScriptCore.framework/Versions/A/Helpers/jsc')


class Page(HTMLParser):
    def __init__(self, path):
        super().__init__()
        self.scripts = []
        self.tags = []
        self.active = None
        self.feed(path.read_text())

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        self.tags.append((tag, attrs))
        if tag == 'script':
            self.active = attrs
            if 'src' in attrs:
                assert attrs['src'] == 'assets/portfolio-analytics.js'
                assert 'defer' in attrs
                self.scripts.append((True, (ROOT / attrs['src']).read_text()))
            else:
                self.scripts.append((False, ''))

    def handle_endtag(self, tag):
        if tag == 'script':
            self.active = None

    def handle_data(self, data):
        if self.active is not None and 'src' not in self.active:
            self.scripts[-1] = (False, self.scripts[-1][1] + data)


harness = r"""
function assert(b,m) { if (!b) throw Error(m); }
class Target {
  constructor() {this.listeners={};this.hidden=false;this.dataset={};this.attrs={};}
  addEventListener(k,fn) {(this.listeners[k]??=[]).push(fn);}
  fire(type,options={}) {
    const e={type,button:0,defaultPrevented:false,...options};
    for (const fn of this.listeners[type]||[]) fn(e);
    return e;
  }
  setAttribute(k,v) {this.attrs[k]=v;}
}
let splashLink = new Target(), hint = new Target(), little = new Target(),
    titanic = new Target(), film = new Target(), fallback = new Target(),
    filmCard = new Target(), filterMock=new Target(), buttonList=[];
let paused=0;
film.pause=()=>paused++;
film.querySelector=(q)=>q==='a'?fallback:null;
splashLink.querySelector=(q)=>q==='.click-hint'?hint:null;
for (const [card,category] of [[little,'arcade'],[titanic,'ai'],[filmCard,'videos']]) {
  card.dataset.category=category;
  card.querySelector=(q)=>q==='video'&&card===filmCard?film:null;
}
for (const filter of ['all','arcade','ai','videos']) {
  const b=new Target();b.dataset.filter=filter;buttonList.push(b);
}
filterMock.hidden=true; filterMock.querySelectorAll=()=>buttonList;
globalThis.window=new Target();
globalThis.location={origin:ORIGIN,pathname:PATH};
globalThis.document={
  querySelector(q) {
    return ({
      'main a':splashLink,
      '#game-cards a[href="/little-updraft/"]':little,
      '#game-cards a[href="/survive-titanic/"]':titanic,
      '.film video':film,
      '.film a[data-film-link]':null
    })[q]||null;
  },
  querySelectorAll(q){assert(q==='#game-cards [data-category]','selector');return [little,titanic,filmCard];},
  getElementById(q){assert(q==='game-filters','filter id');return filterMock;}
};
let events=[], fail='none', timer, clearCount=0;
globalThis.setTimeout=(fn,ms)=>{assert(ms===2500,'hint time changed');timer=fn;return 1;};
globalThis.clearTimeout=()=>{timer=null;clearCount++;};
globalThis.fetch=(url,opts)=>{
  assert(url==='https://km-analytics.kurt-meehan-pro.workers.dev/project-event','endpoint');
  assert(opts.method==='POST'&&opts.credentials==='omit'&&opts.keepalive===true&&opts.referrerPolicy==='no-referrer','privacy options');
  assert(opts.headers['Content-Type']==='text/plain;charset=UTF-8','content type');
  const body=JSON.parse(opts.body);
  assert(Object.keys(body).sort().join(',')==='event,page,project','unexpected analytics payload');
  assert(body.project==='portfolio','project');
  assert(body.page===(PATH==='/projects.html'?'projects':'splash'),'page');
  events.push(body.event);
  if(fail==='throw') throw Error('offline');
  if(fail==='reject') return Promise.reject(Error('offline'));
  return Promise.resolve({});
};
function expect(...expected){assert(JSON.stringify(events)===JSON.stringify(expected),JSON.stringify(events));}
"""

splash = r"""
expect(); window.fire('pageshow'); expect('page_view');
assert(hint.hidden&&timer,'splash timer'); timer(); assert(!hint.hidden,'hint visible');
let click=splashLink.fire('click');assert(!click.defaultPrevented,'navigation blocked');
assert(hint.hidden,'click hides hint');expect('page_view','projects_click');
splashLink.fire('auxclick',{button:1});
splashLink.fire('auxclick',{button:2});
splashLink.fire('click',{defaultPrevented:true});
expect('page_view','projects_click','projects_click');
window.fire('pagehide'); window.fire('pageshow');
expect('page_view','projects_click','projects_click','page_view');
fail='throw';splashLink.fire('click');fail='reject';splashLink.fire('click');
expect('page_view','projects_click','projects_click','page_view','projects_click','projects_click');
"""

projects = r"""
expect(); assert(!filterMock.hidden,'filters exposed'); window.fire('pageshow');
little.fire('click'); titanic.fire('auxclick',{button:1});
film.fire('play'); film.fire('playing'); film.fire('playing'); film.fire('pause');film.fire('playing');
expect('page_view','little_updraft_click','survive_titanic_click','russian_nesting_dolls_click');
buttonList[1].fire('click');
assert(filmCard.hidden&&paused===1,'filter pauses video');
buttonList[3].fire('click'); assert(!filmCard.hidden&&little.hidden&&titanic.hidden,'video filter');
film.fire('playing');
expect('page_view','little_updraft_click','survive_titanic_click','russian_nesting_dolls_click');
window.fire('pageshow'); film.fire('playing');
expect('page_view','little_updraft_click','survive_titanic_click','russian_nesting_dolls_click','page_view','russian_nesting_dolls_click');
fail='throw';let click=little.fire('click');assert(!click.defaultPrevented,'navigation blocked');
fail='reject';titanic.fire('click');
expect('page_view','little_updraft_click','survive_titanic_click','russian_nesting_dolls_click','page_view','russian_nesting_dolls_click','little_updraft_click','survive_titanic_click');
"""

def run(page, origin, path, cases):
    doc = Page(ROOT / page)
    assert len(doc.scripts) == 2, 'Expected analytics plus existing inline script'
    scripts = [source for deferred, source in sorted(doc.scripts, key=lambda pair: pair[0])]
    # A deferred head script executes after the inline end-of-body script.
    with tempfile.TemporaryDirectory() as tmp:
        js = Path(tmp) / 'entry.js'
        js.write_text(f'const ORIGIN={json.dumps(origin)},PATH={json.dumps(path)};\n'
                      + harness + '\n' + '\n'.join(scripts) + '\n' + cases)
        subprocess.run([str(JSC), str(js)], check=True)


assert JSC.exists(), 'macOS JavaScriptCore command line tool unavailable'
site='https://kurtmeehanpro.github.io'
run('index.html', site, '/', splash)
run('index.html', site, '/index.html', splash)
run('projects.html', site, '/projects.html', projects)
run('index.html', 'http://localhost:8000', '/', "window.fire('pageshow');splashLink.fire('click');expect();")
run('projects.html', 'http://localhost:8000', '/projects.html', "window.fire('pageshow');little.fire('click');film.fire('playing');expect();")
run('projects.html', site, '/unrelated.html', "window.fire('pageshow');little.fire('click');expect();")
doc = Page(ROOT / 'projects.html')
assert any(t=='footer' and a.get('class')=='analytics-notice' for t,a in doc.tags)
assert not any(t=='footer' for t,a in Page(ROOT/'index.html').tags)
assert any(t=='video' and a.get('src')=='assets/videos/russian-nesting-dolls/film.mp4' for t,a in doc.tags)
print('PASS: 6 mocked entry executions, splash timing, project filtering, playback deduplication, request contract, offline and path gates.')
