// Load, hard crash, backup verification, key rotation, follow-up reminder and delivery webhook.
const {spawn,execFileSync}=require('child_process'),assert=require('assert'),fs=require('fs'),crypto=require('crypto'),http=require('http');
const dir=fs.mkdtempSync(require('os').tmpdir()+'/rel-'),K1='ab'.repeat(32),K2='cd'.repeat(32),hook=Buffer.from('hooksecret').toString('base64');
const stub=http.createServer((q,r)=>r.end('{"id":"m1"}')).listen(3986);
const base={...process.env,DB:dir+'/care.db',PORT:3987,REQUIRE_MFA:'0',RATE_LIMIT:'100000',REMIND_MS:'300',DATA_KEY:K1,BACKUP_KEY:'ef'.repeat(32),ADMIN_EMAIL:'a@x.test',ADMIN_PASSWORD:'test-password-1',EMAIL_URL:'http://127.0.0.1:3986',RESEND_API_KEY:'t',EMAIL_FROM:'c@x.test',RESEND_WEBHOOK_SECRET:'whsec_'+hook};
const sleep=ms=>new Promise(r=>setTimeout(r,ms));let s,cookie='';
const start=async env=>{s=spawn('node',['server.js'],{cwd:__dirname,env,stdio:'ignore'});await sleep(900)},stop=async()=>{s.kill('SIGKILL');await sleep(300)};
const call=(p,b,h={})=>fetch('http://127.0.0.1:3987/api/'+p,{method:b?'POST':'GET',headers:{cookie,'content-type':'application/json',...h},body:b&&(typeof b==='string'?b:JSON.stringify(b))});
const c=async(p,b,want=200)=>{const r=await call(p,b),d=await r.json();assert.equal(r.status,want,p+' '+d.error);cookie=r.headers.get('set-cookie')?.split(';')[0]||cookie;return d};
const login=email=>c('login',{email,password:'test-password-1'});
(async()=>{try{await start(base);await login('a@x.test');await c('users',{name:'D',email:'d@x.test',password:'test-password-1',roles:['doctor']});await login('d@x.test');
 const ids=(await Promise.all(Array.from({length:30},(_,i)=>c('patients',{name:'P'+i,email:`p${i}@x.test`,password:'test-password-1',history:'H'+i})))).map(x=>x.id);
 await c(`patients/${ids[0]}/followup`,{date:'2000-01-01'});
 const times=[];for(let i=0;i<20;i++)await Promise.all(Array.from({length:25},async()=>{const t=Date.now();await c('patients');times.push(Date.now()-t)}));times.sort((a,b)=>a-b);
 await sleep(800);assert((await c('notifications')).some(n=>n.body.includes('follow-up')));
 await stop();await start(base);assert.equal((await c('patients')).length,30);
 await c('users',{},403);await login('a@x.test');assert((await c('audit')).some(a=>a.action.startsWith('DENIED')));
 const body='{"type":"email.delivered","data":{"email_id":"m1"}}',ts=String(Math.floor(Date.now()/1000)),sig='v1,'+crypto.createHmac('sha256',Buffer.from(hook,'base64')).update('e1.'+ts+'.'+body).digest('base64');
 assert.equal((await call('webhooks/resend',body,{'svix-id':'e1','svix-timestamp':ts,'svix-signature':'v1,bad'})).status,401);
 assert.equal((await call('webhooks/resend',body,{'svix-id':'e1','svix-timestamp':ts,'svix-signature':sig})).status,200);
 assert((await c('outbox')).messages.some(m=>m.status==='delivered'));
 execFileSync('node',['backup.js',dir+'/bk'],{cwd:__dirname,env:base,stdio:'ignore'});execFileSync('node',['verify.js',dir+'/bk'],{cwd:__dirname,env:base,stdio:'ignore'});
 await stop();await start({...base,DATA_KEY:K2,DATA_KEY_OLD:K1});await stop();await start({...base,DATA_KEY:K2});await login('d@x.test');assert.equal((await c('patients/'+ids[3])).history,'H3');
 console.log(`PASS: reliability (500 patient-list requests, 25 at a time: median ${times[250]} ms, p95 ${times[475]} ms)`)
 }catch(e){console.error('FAIL',e.message);process.exitCode=1}finally{s?.kill();stub.close()}})();
