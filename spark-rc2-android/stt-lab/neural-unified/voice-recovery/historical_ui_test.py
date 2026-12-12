from pathlib import Path
from playwright.sync_api import sync_playwright
import threading,http.server,socketserver,functools,json
p=Path('/mnt/data/v116-lab')
class Handler(http.server.SimpleHTTPRequestHandler):
 def log_message(self,*a):pass
with socketserver.TCPServer(('127.0.0.1',0),functools.partial(Handler,directory=str(p))) as httpd:
 threading.Thread(target=httpd.serve_forever,daemon=True).start()
 with sync_playwright() as pw:
  b=pw.chromium.launch(executable_path='/usr/bin/chromium',headless=True,args=['--no-sandbox','--disable-dev-shm-usage']);ctx=b.new_context(viewport={'width':393,'height':851},is_mobile=True,has_touch=True,device_scale_factor=1);page=ctx.new_page();errors=[];page.on('pageerror',lambda e:errors.append(str(e)));page.set_default_timeout(5000)
  init='''window.testCalls=[];window.SparkAndroid={zenTheme:(...a)=>testCalls.push(['theme',...a]),configureVoice:()=>{},voiceDiagnostic:()=>{},saveProgress:()=>{}};window.SparkVoice={probe:()=>{},speak:(...a)=>testCalls.push(['speak',...a]),stop:()=>{},importNeural:()=>{},restoreNeural:()=>{}};window.SparkUnified={arm:(...a)=>testCalls.push(['arm',...a]),stop:()=>{},cancelAttempt:()=>{},watchReading:id=>{},listen:id=>testCalls.push(['listen',id]),importParakeet:()=>{},restoreParakeet:()=>{},testLocal:()=>testCalls.push(['testLocal'])};'''
  n=0
  def check(cond,label):
   global n
   assert cond,label
   n+=1
  storage={}
  def load():
   global page,storage
   try:storage=page.evaluate('window.mockStore||{}')
   except Exception:pass
   page.close();page=ctx.new_page();page.on('pageerror',lambda e:errors.append(str(e)));page.set_default_timeout(5000)
   page.evaluate(init);page.evaluate('(data)=>{window.mockStore=data;Object.defineProperty(window,"localStorage",{value:{getItem:k=>mockStore[k]??null,setItem:(k,v)=>{mockStore[k]=v}}});}',storage)
   page.set_content((p/'index.html').read_text())
   for name in ['natural_voice.js','voice_unified.js']:page.add_script_tag(path=str(p/name))
   page.add_style_tag(path=str(p/'zen-v116.css'));page.add_script_tag(path=str(p/'zen-v116.js'));page.wait_for_function('!!window.SparkZen');page.evaluate('AnreNaturalVoice.voices(["Mock RO offline"])')
  def nav(label):page.locator('#zen-nav').get_by_role('button',name=label,exact=True).click()
  def select(label,value):
   page.get_by_role('button',name=label,exact=True).click();page.locator('#spark-modal').get_by_role('button',name=value,exact=True).click()
  def shot(name):page.screenshot(path=str(p/(name+'.png')),full_page=True,animations='disabled')
  load();check(page.locator('#spark-draft').is_visible(),'home selection');check(page.locator('#sapphire-mic').is_visible(),'mic');check(page.locator('select:visible').count()==0,'no visible native picker');page.locator('#sapphire-grades').get_by_role('button',name='G1',exact=True).click();shot('home-dark');page.get_by_role('button',name='Subiecte',exact=True).click();check(page.locator('#spark-modal').is_visible(),'custom sheet');shot('subject-dark');page.locator('#spark-modal').get_by_role('button',name='Legislație',exact=True).click();check(page.locator('#spark-draft-category').input_value()=='Legislație','select subject');page.locator('#spark-draft-start').click();page.locator('#learn .question').wait_for(state='visible');check(page.evaluate('s.settings.grade')=='I','grade I');check(page.evaluate('s.settings.category')=='Legislație','actual category');q=page.evaluate('JSON.stringify({current:s.current,mission:s.mission,settings:s.settings,seq:s.seq})');shot('study-dark');nav('Acasă');check(page.locator('#spark-draft').is_visible(),'draft visible with active mission');check(page.locator('#sapphire-resume').is_visible(),'resume card visible');page.locator('#sapphire-grades').get_by_role('button',name='G2',exact=True).click();select('Specializare Grad II','G2 B');select('Subiecte','Electrotehnică');check(page.evaluate('JSON.stringify({current:s.current,mission:s.mission,settings:s.settings,seq:s.seq})')==q,'draft does not mutate active session');shot('paused-dark');page.locator('#spark-draft-start').click();check(page.locator('#spark-modal').is_visible(),'custom confirm');shot('replace-dark');page.locator('#spark-modal').get_by_role('button',name='Renunță',exact=True).click();check(page.evaluate('JSON.stringify({current:s.current,mission:s.mission,settings:s.settings,seq:s.seq})')==q,'cancel preserves session');page.locator('#sapphire-resume').click();check(page.evaluate('JSON.stringify({current:s.current,mission:s.mission,settings:s.settings,seq:s.seq})')==q,'resume exact');page.locator('#learn .answer').first.click();answered=page.evaluate('JSON.stringify({current:s.current,feedback:s.feedback,seq:s.seq})');nav('Acasă');load();check(page.locator('#sapphire-resume').is_visible(),'reload resume');page.locator('#sapphire-resume').click();check(page.evaluate('JSON.stringify({current:s.current,feedback:s.feedback,seq:s.seq})')==answered,'feedback restored');nav('Acasă');page.locator('#sapphire-grades').get_by_role('button',name='G2',exact=True).click();select('Specializare Grad II','G2 B');select('Subiecte','Electrotehnică');page.locator('#spark-draft-start').click();page.locator('#spark-modal').get_by_role('button',name='Începe alta',exact=True).click();check(page.evaluate('s.settings.grade')=='IIB','new grade');check(page.evaluate('s.settings.category')=='Electrotehnică','new subject');check(page.evaluate('s.seq')==json.loads(answered)['seq'],'no duplicate score');nav('Acasă');page.locator('#sapphire-new').click();page.locator('#spark-modal').get_by_role('button',name='Abandonează',exact=True).click();check(page.evaluate('s.current===null && s.mission.ended'),'abandon');check(page.locator('#spark-draft').is_visible(),'no forced finish');
  for family in ['sapphire','emerald','ruby','amber']:
   for theme in ['dark','light']:
    nav('Setări');page.locator(f'[data-swatch={family}]').click();page.locator('#sapphire-mode button').nth(0 if theme=='dark' else 1).click();check(page.evaluate('document.documentElement.dataset.glass')==family,'family');check(page.evaluate('document.documentElement.dataset.theme')==theme,'theme');check(page.locator('select:visible').count()==0,'settings native select hidden');shot(f'{family}-{theme}-settings');nav('Acasă');check(page.evaluate('document.documentElement.scrollWidth<=innerWidth+1'),'home no overflow');shot(f'{family}-{theme}-home')
  for width in [320,360,393,480]:
   page.set_viewport_size({'width':width,'height':851});check(page.evaluate('document.documentElement.scrollWidth<=innerWidth+1'),'width '+str(width));check(page.locator('#sapphire-mic').bounding_box()['width']>=44,'mic target')
  page.set_viewport_size({'width':393,'height':851});nav('Setări');page.locator('#spark-test-stt').click();check(page.evaluate('testCalls.some(x=>x[0]==="testLocal")'),'diagnostic bridge');page.evaluate('SparkZen.diagnosticStatus("MIC_OPEN · INFERENCE_RUNNING")');check('INFERENCE_RUNNING' in page.locator('#spark-stt-status').inner_text(),'diagnostic visible');check(not errors,'JS errors '+str(errors));print('V116_UI_BROWSER',n,'PASS');b.close();httpd.shutdown()
