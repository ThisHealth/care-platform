# Full user journey in a real browser. AI is a local stub. Needs Python Playwright.
import hmac,base64,struct,os,json,subprocess,time,threading
from http.server import BaseHTTPRequestHandler,HTTPServer
from playwright.sync_api import sync_playwright
class Stub(BaseHTTPRequestHandler):
  def do_POST(s):
    b=json.loads(s.rfile.read(int(s.headers['content-length'])));m=b['messages'][-1]['content']
    r={'stop_reason':'tool_use','content':[{'type':'tool_use','id':'1','name':'suggest_to_care_team','input':{'suggestion':'Review diet'}}]} if b.get('tools') and isinstance(m,str) else {'content':[{'type':'text','text':'Stub reply'}]}
    s.send_response(200);s.end_headers();s.wfile.write(json.dumps(r).encode())
  def log_message(*a):pass
threading.Thread(target=HTTPServer(('127.0.0.1',3996),Stub).serve_forever,daemon=True).start()
env={**os.environ,'REQUIRE_MFA':'0','DATA_KEY':'ab'*32,'DB':':memory:','PORT':'3997','ADMIN_EMAIL':'a@x.test','ADMIN_PASSWORD':'test-password-1','ANTHROPIC_API_KEY':'test','AI_URL':'http://127.0.0.1:3996'}
srv=subprocess.Popen(['node','server.js'],env=env,stderr=subprocess.DEVNULL);time.sleep(1);errors=[];PW='test-password-1'
def box(g,t):return g.locator(f'main section:has(> h2:text-is("{t}"))')
def press(g,scope,label):
  g.evaluate("document.querySelector('#msg').textContent=''");scope.locator(f'button:text-is("{label}")').first.click()
  g.wait_for_function("!['','Working…'].includes(document.querySelector('#msg').textContent)")
  m=g.inner_text('#msg');assert m in ('Saved','Uploaded','Reply received','Booked'),f'{label}: {m}'
def tab(g,n):g.click(f'header button:text-is("{n}")');g.wait_for_timeout(700)
def fill(scope,v):
  for k,x in v.items():
    el=scope.locator(f'[name={k}]').first
    if el.evaluate('e=>e.tagName')=='SELECT':el.select_option(label=x)
    elif el.get_attribute('type')=='checkbox':el.check()
    else:el.fill(x)
def add(g,title,v,label):s=box(g,title);fill(s,v);press(g,s,label)
def fill_row(g):
  r=g.locator('main tr:has-text("Synthetic Patient")').last;r.locator('select').select_option(label='Nurse');return r
try:
  with sync_playwright() as p:
    br=p.chromium.launch()
    def login(email,org='',w=1200):
      g=br.new_page(viewport={'width':w,'height':800},bypass_csp=True);g.on('pageerror',lambda e:errors.append(str(e)));g.goto('http://127.0.0.1:3997')
      g.fill('[name=org]',org);g.fill('[name=email]',email);g.fill('[name=password]',PW);g.click('form button');g.wait_for_selector('header >> text=Sign out');g.wait_for_timeout(500);return g
    op=login('a@x.test');tab(op,'Organizations');add(op,'New organization',{'slug':'clinic','name':'Clinic','email':'c@x.test','password':PW},'Create organization')
    a=login('c@x.test','clinic');tab(a,'Users');add(a,'Create account',{'name':'Doc','email':'d@x.test','password':PW,'role':'doctor'},'Create account')
    tab(a,'Subscription');add(a,'Your subscription',{'plan':'Starter'},'Change plan');assert 'trialing' in box(a,'Your subscription').inner_text()
    d=login('d@x.test','clinic');tab(d,'Patients');add(d,'Register patient',{'name':'Synthetic Patient','email':'p@x.test','password':PW},'Register patient')
    d.click('button:text-is("Open")');d.wait_for_timeout(700);press(d,box(d,'Care services'),'Assign service')
    tab(a,'Assistants');a.locator('[name=file]').set_input_files({'name':'guide.txt','mimeType':'text/plain','buffer':b'Fibre helps digestion'});press(a,box(a,'Knowledge documents'),'Upload document')
    add(a,'New assistant',{'name':'Helper','description':'d','prompt':'p','t_suggest_to_care_team':'1'},'Create draft')
    for s in ['testing','published']:
      a.click(f'button:text-is("Move to {s}")');a.wait_for_timeout(900)
    tab(d,'Patients');d.click('button:text-is("Open")');d.wait_for_timeout(700);press(d,box(d,'Care services'),'Assign assistant')
    tab(a,'Services');add(a,'Progress measures',{'name':'Weight','unit':'kg'},'Add measure')
    tab(a,'Users');add(a,'Create account',{'name':'Nurse','email':'n@x.test','password':PW,'role':'care team'},'Create account')
    tab(a,'Patients');press(a,fill_row(a),'Assign')
    n=login('n@x.test','clinic',375);assert 'Tasks I completed' in n.inner_text('main');tab(n,'Patients');n.click('button:text-is("Open")');n.wait_for_timeout(900);assert 'Synthetic Patient' in n.inner_text('main');assert n.locator('button:text-is("Assign service")').count()==0
    m=login('p@x.test','clinic',375);assert 'Summary' in m.inner_text('main');tab(m,'My care')
    press(m,box(m,'AI consent and your data'),'I agree')
    add(m,'Helper',{'message':'What about fibre?'},'Send message');assert 'guide.txt' in box(m,'Helper').inner_text()
    add(m,'Progress',{'value':'70'},'Add reading')
    add(m,'Appointments',{'at':'2099-01-01T10:00','reason':'Review'},'Book appointment')
    if m.evaluate('document.documentElement.scrollWidth-innerWidth')>2:errors.append('patient page overflows on phone')
    tab(d,'Patients');d.click('button:text-is("Open")');d.wait_for_timeout(700);press(d,box(d,'AI suggestions to review'),'Approve')
    t=d.inner_text('main');assert all(x in t for x in ['Approved AI suggestion','What about fibre?','Weight','Review'])
    s=box(d,'Care plan milestones');fill(s,{'title':'Walk daily'});press(d,s,'Add milestone');assert 'Walk daily' in box(d,'Care plan milestones').inner_text()
    assert 'Approved AI suggestion' in box(d,'Activity timeline').inner_text() and 'Approved AI suggestion' not in box(m,'Activity timeline').inner_text()
    s=box(d,'New task or review request');fill(s,{'title':'Call patient'});press(d,s,'Create task');tab(d,'Tasks');press(d,d.locator('main'),'Complete');assert 'status: done' in d.inner_text('main')
    tab(d,'Home');assert 'Tasks I completed' in d.inner_text('main')
    with d.expect_download() as dl: d.locator('button:text-is("Export CSV")').first.click()
    assert dl.value.path()
    for g,name in [(op,'operator'),(a,'admin')]:
      tab(g,'Home');assert 'Summary' in g.inner_text('main') and g.inner_text('#msg')==''
      g.set_viewport_size({'width':375,'height':800});g.wait_for_timeout(300)
      if g.evaluate('document.documentElement.scrollWidth-innerWidth')>2: errors.append(name+' dashboard overflows')
      assert 'Summary' in g.inner_text('main');g.set_viewport_size({'width':1200,'height':800})
    tab(a,'Assistants');a.click('button:text-is("Use Nutrition template")');a.wait_for_timeout(900);assert box(a,'New assistant').locator('[name=name]').input_value()=='Nutrition assistant'
    tab(m,'Account');press(m,box(m,'Notification categories'),'Save categories');tab(m,'My care')
    tab(d,'Account');s=box(d,'Two-step sign in');fill(s,{'current':PW});s.locator('button:text-is("Start setup")').click();d.wait_for_timeout(700)
    key=box(d,'Add this key to your authenticator app').locator('p').inner_text().strip()
    h=hmac.new(base64.b32decode(key),struct.pack('>Q',int(time.time())//30),'sha1').digest();o=h[19]&15
    fill(box(d,'Add this key to your authenticator app'),{'code':'%06d'%((struct.unpack('>I',h[o:o+4])[0]&0x7fffffff)%1000000)});d.click('button:text-is("Turn on")');d.wait_for_selector('text=Save these recovery codes now')
    with m.expect_download() as dl: m.click('button:text-is("Download my data")')
    assert 'What about fibre?' in open(dl.value.path()).read()
    br.close()
finally:srv.terminate()
print('\n'.join(errors) or 'BROWSER JOURNEY PASS')
