// Email queue with retry, password reset, two-step sign in and isolation of reset links. Email provider is a local stub.
const {spawn}=require('child_process'),http=require('http'),assert=require('assert'),{code}=require('./comms');
const mail=[];let fails=1;const stub=http.createServer(async(q,r)=>{let s='';for await(const c of q)s+=c;if(fails-->0){r.statusCode=500;return r.end()}mail.push(JSON.parse(s));r.end('{"id":"m1"}')}).listen(3991,async()=>{
 const s=spawn('node',['server.js'],{cwd:__dirname,env:{...process.env,DATA_KEY:'ab'.repeat(32),REQUIRE_MFA:'0',DB:':memory:',PORT:3990,ADMIN_EMAIL:'a@x.test',ADMIN_PASSWORD:'test-password-1',EMAIL_URL:'http://127.0.0.1:3991',RESEND_API_KEY:'t',EMAIL_FROM:'care@x.test',APP_URL:'http://app.test',REMIND_MS:'300',EMAIL_RETRY_SEC:'1'}});
 let cookie='';const c=async(p,b,want=200)=>{const r=await fetch('http://127.0.0.1:3990/api/'+p,{method:b?'POST':'GET',headers:{cookie,'content-type':'application/json'},body:b&&JSON.stringify(b)});const d=await r.json();assert.equal(r.status,want,p+' '+d.error);cookie=r.headers.get('set-cookie')?.split(';')[0]||cookie;return d};
 const wait=ms=>new Promise(r=>setTimeout(r,ms)),who={email:'a@x.test'};
 try{await wait(800);await c('forgot',who);await c('forgot',{email:'nobody@x.test'});await wait(3000);assert.equal(mail.length,1);
  const [org,token]=mail[0].text.split('#reset=')[1].split('.');
  await c('reset',{org:'other',token,password:'new-password-1'},401);await c('reset',{org,token,password:'new-password-1'});await c('reset',{org,token,password:'new-password-2'},400);
  const login={...who,password:'new-password-1'};await c('login',login);const {secret}=await c('mfa/setup',{current:'new-password-1'}),step=Math.floor(Date.now()/30000);
  await c('mfa/enable',{code:code(secret,step-1)});await c('login',login,401);await c('login',{...login,code:code(secret,step)});await c('login',{...login,code:code(secret,step)},401);
  const o=await c('outbox');assert(o.messages.every(m=>m.status==='accepted'));
  console.log('PASS: email retry, password reset, two-step sign in')
 }catch(e){console.error('FAIL',e.message);process.exitCode=1}finally{s.kill();stub.close()}});
