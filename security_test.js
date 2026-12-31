// Direct API attacks, required two-step sign in, recovery codes, encryption at rest and production checks.
const {spawn,spawnSync}=require('child_process'),assert=require('assert'),fs=require('fs'),{code}=require('./comms');
const dir=fs.mkdtempSync(require('os').tmpdir()+'/sec-'),env={...process.env,DB:dir+'/care.db',PORT:3989,DATA_KEY:'ab'.repeat(32),ADMIN_EMAIL:'a@x.test',ADMIN_PASSWORD:'test-password-1'};
const start=()=>spawn('node',['server.js'],{cwd:__dirname,env,stdio:'ignore'}),wait=()=>new Promise(r=>setTimeout(r,900));
const client=()=>{let cookie='';return async(p,b,want=200)=>{const r=await fetch('http://127.0.0.1:3989/api/'+p,{method:b?'POST':'GET',headers:{cookie,'content-type':'application/json'},body:b&&JSON.stringify(b)});const d=await r.json();assert.equal(r.status,want,p+' '+d.error);cookie=r.headers.get('set-cookie')?.split(';')[0]||cookie;return d}};
async function staff(email){const c=client(),login={email,password:'test-password-1'};await c('login',login);await c('patients',null,403);
 const {secret}=await c('mfa/setup',{current:login.password}),{codes}=await c('mfa/enable',{code:code(secret,Math.floor(Date.now()/30000)-1)});
 await c('login',{...login,code:codes[0]});await c('login',{...login,code:codes[0]},401);await c('login',{...login,code:codes[1]});return c}
(async()=>{let s=start();try{await wait();const admin=await staff('a@x.test');
 const user=(email,role)=>({name:email,email,password:'test-password-1',roles:[role]});
 await admin('users',user('x@x.test','constructor'),400);await admin('users',user('d@x.test','doctor'));await admin('users',user('e@x.test','doctor'));await admin('users',user('n@x.test','care_team'));
 const doc=await staff('d@x.test'),other=await staff('e@x.test'),nurse=await staff('n@x.test');
 const reg=e=>doc('patients',{name:e,email:e,password:'test-password-1',history:'SECRET-HISTORY'}),{id}=await reg('p@x.test');await reg('q@x.test');
 await doc(`patients/${id}/notes`,{kind:'note',body:'SECRET-NOTE'});assert.equal((await doc('patients/'+id)).history,'SECRET-HISTORY');
 const q=client();await q('login',{email:'q@x.test',password:'test-password-1'});
 for(const who of [q,other,nurse,admin])await who('patients/'+id,null,404);
 for(const p of ['users','agents/1/log','documents','outbox','audit','stats/2000-01-01/2099-01-01','orgs','roles'])await q(p,p==='documents'?{}:null,403);
 for(const [p,b] of [['notes',{kind:'note',body:'x'}],['consent',{granted:true,version:1}],['readings',{measure_id:1,value:1}],['record',{}]])await q(`patients/${id}/${p}`,b,p==='notes'||p==='record'?403:404);
 await doc(`patients/${id}/erase`,{confirm:'p@x.test'},403);await admin(`patients/${id}/erase`,{confirm:'wrong'},400);await admin(`patients/${id}/erase`,{confirm:'p@x.test'});
 assert.equal((await fetch('http://127.0.0.1:3989/health')).status,200);
 s.kill();await wait();const raw=Buffer.concat(fs.readdirSync(dir).filter(f=>f.startsWith('care.db')).map(f=>fs.readFileSync(dir+'/'+f)));assert(!raw.includes('SECRET-HISTORY')&&!raw.includes('SECRET-NOTE'));
 s=start();await wait();await doc('patients/'+id);
 assert.equal(spawnSync('node',['server.js'],{cwd:__dirname,env:{...env,NODE_ENV:'production'},timeout:5000}).status,1);
 assert.notEqual(spawnSync('node',['server.js'],{cwd:__dirname,env:{...env,DATA_KEY:'cd'.repeat(32)},timeout:5000}).status,0);
 console.log('PASS: security')}catch(e){console.error('FAIL',e.message);process.exitCode=1}finally{s.kill()}})();
