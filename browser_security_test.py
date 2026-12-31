# Two-step setup, recovery codes, password reset, payment window, documents, rescheduling, consent withdrawal, erasure.
import os,json,time,subprocess,threading,tempfile,hmac,base64,struct
from http.server import BaseHTTPRequestHandler,HTTPServer
from playwright.sync_api import sync_playwright
mail=[]
class Stub(BaseHTTPRequestHandler):
  def do_POST(s):
    b=json.loads(s.rfile.read(int(s.headers['content-length'])))
    if s.path!='/orders': mail.append(b)
    s.send_response(200);s.end_headers();s.wfile.write(b'{"id":"order_1"}')
  def log_message(*a):pass
threading.Thread(target=HTTPServer(('127.0.0.1',3985),Stub).serve_forever,daemon=True).start()
U='http://127.0.0.1:3984';S='http://127.0.0.1:3985';PW='test-password-1'
env={**os.environ,'DB':tempfile.mkdtemp()+'/care.db','PORT':'3984','DATA_KEY':'ab'*32,'ADMIN_EMAIL':'a@x.test','ADMIN_PASSWORD':PW,'REMIND_MS':'500','APP_URL':U,'EMAIL_URL':S,'RESEND_API_KEY':'t','EMAIL_FROM':'c@x.test','RAZORPAY_URL':S,'RAZORPAY_KEY_ID':'k','RAZORPAY_KEY_SECRET':'s'}
srv=subprocess.Popen(['node','server.js'],env=env,stderr=subprocess.DEVNULL);time.sleep(1);errors=[]
def totp(k):
  h=hmac.new(base64.b32decode(k),struct.pack('>Q',int(time.time())//30),'sha1').digest();o=h[19]&15;return '%06d'%((struct.unpack('>I',h[o:o+4])[0]&0x7fffffff)%1000000)
def box(g,t):return g.locator(f'main section:has(> h2:text-is("{t}"))')
def api(g,p,b=None):return g.evaluate('([p,b])=>api(p,b)',[p,b])
def tab(g,n):g.click(f'header button:text-is("{n}")');g.wait_for_timeout(800)
def press(g,scope,label,want='Saved'):
  g.evaluate("document.querySelector('#msg').textContent=''");scope.locator(f'button:text-is("{label}")').first.click();g.wait_for_selector(f'#msg >> text={want}')
def narrow(g,n):
  if g.evaluate('document.documentElement.scrollWidth-innerWidth')>2: errors.append(n+' overflows')
try:
  with sync_playwright() as p:
    br=p.chromium.launch()
    def page(w=1200):
      g=br.new_page(viewport={'width':w,'height':800},bypass_csp=True);g.on('pageerror',lambda e:errors.append(str(e)));g.goto(U);return g
    def signin(g,email,org='',code='',pw=PW):
      g.wait_for_selector('[name=code]');g.fill('[name=org] >> nth=0',org);g.fill('[name=email] >> nth=0',email);g.fill('[name=password]',pw);g.fill('[name=code]',code);g.click('button:text-is("Sign in")');g.wait_for_selector('header >> text=Sign out');g.wait_for_timeout(700)
    def enrol(email,org='',w=1200):
      g=page(w);signin(g,email,org);assert g.locator('header button').count()==2
      s=box(g,'Two-step sign in');s.locator('[name=current]').fill(PW);s.locator('button').click();k=box(g,'Add this key to your authenticator app')
      key=k.locator('p').inner_text().strip();k.locator('[name=code]').fill(totp(key));k.locator('button').click();g.wait_for_selector('text=Save these recovery codes now')
      codes=g.locator('#app p').first.inner_text().split();narrow(g,'codes');g.click('button:text-is("Continue to sign in")');return g,codes
    op,c0=enrol('a@x.test');signin(op,'a@x.test',code=c0[0]);api(op,'orgs',{'slug':'clinic','name':'Clinic','email':'c@x.test','password':PW})
    a,ac=enrol('c@x.test','clinic');signin(a,'c@x.test','clinic',ac[0])
    tab(a,'Account');a.click('button:text-is("Sign out")')
    a.fill('[name=org] >> nth=1','clinic');a.fill('[name=email] >> nth=1','c@x.test');a.click('button:text-is("Send reset link")')
    for i in range(20):
      link=[m['text'] for m in mail if '#reset=' in m['text']]
      if link: break
      a.wait_for_timeout(500)
    a.goto(link[0].split(': ',1)[1]);a.reload();NEW='new-password-22';a.fill('[name=password]',NEW);a.click('button:text-is("Set password")');signin(a,'c@x.test','clinic',ac[1],NEW)
    api(a,'subscription',{'plan':'Starter'});api(a,'subscription',{'plan':'Professional'})
    a.route('https://checkout.razorpay.com/**',lambda r:r.fulfill(content_type='text/javascript',body='window.Razorpay=function(o){this.open=()=>{window.opened=o.order_id}}'))
    tab(a,'Subscription');a.click('button:text-is("Pay now")');a.wait_for_function("window.opened==='order_1'")
    tab(a,'Assistants');a.locator('[name=file]').set_input_files({'name':'g.txt','mimeType':'text/plain','buffer':b'Fibre'});press(a,box(a,'Knowledge documents'),'Upload document','Uploaded')
    press(a,box(a,'Knowledge documents'),'Delete','Deleted');assert 'g.txt' not in box(a,'Knowledge documents').inner_text()
    api(a,'users',{'name':'Doc','email':'d@x.test','password':PW,'roles':['doctor']})
    d,dc=enrol('d@x.test','clinic',375);signin(d,'d@x.test','clinic',dc[0]);api(d,'patients',{'name':'Synthetic','email':'p@x.test','password':PW})
    tab(d,'Account');narrow(d,'doctor account');tab(d,'Patients');d.click('button:text-is("Open")');d.wait_for_timeout(900)
    s=box(d,'Follow-up');s.locator('[name=date]').fill('2099-01-01');press(d,s,'Set follow-up')
    s=box(d,'Appointments');s.locator('[name=at]').last.fill('2099-01-01T10:00');s.locator('[name=reason]').fill('Review');press(d,s,'Book appointment','Booked')
    s=box(d,'Appointments');s.locator('[name=at]').first.fill('2099-02-01T11:00');press(d,s,'Reschedule','Rescheduled');assert 'Feb' in box(d,'Appointments').inner_text();narrow(d,'doctor patient')
    m=page(375);signin(m,'p@x.test','clinic');tab(m,'My care');press(m,m.locator('main'),'I agree');press(m,m.locator('main'),'Withdraw consent');assert m.locator('button:text-is("I agree")').count()==1;narrow(m,'patient')
    tab(a,'Patients');s=box(a,'Erase chats and readings, deactivate account');s.locator('[name=confirm]').fill('p@x.test');press(a,s,'Erase','Erased')
    m.reload();m.wait_for_selector('text=Sign in')
    br.close()
finally:srv.terminate()
print('\n'.join(errors) or 'BROWSER SECURITY PASS')
