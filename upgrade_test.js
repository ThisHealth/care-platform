// An existing unencrypted database is encrypted on first start with DATA_KEY, leaving no readable copy.
const {spawn}=require('child_process'),assert=require('assert'),fs=require('fs');
const dir=fs.mkdtempSync(require('os').tmpdir()+'/up-'),base={...process.env,REQUIRE_MFA:'0',DB:dir+'/care.db',PORT:3988,ADMIN_EMAIL:'a@x.test',ADMIN_PASSWORD:'test-password-1'};
let cookie='';const c=async(p,b)=>{const r=await fetch('http://127.0.0.1:3988/api/'+p,{method:b?'POST':'GET',headers:{cookie,'content-type':'application/json'},body:b&&JSON.stringify(b)});const d=await r.json();assert.equal(r.status,200,d.error);cookie=r.headers.get('set-cookie')?.split(';')[0]||cookie;return d};
const run=async(env,f)=>{const s=spawn('node',['server.js'],{cwd:__dirname,env,stdio:'ignore'});await new Promise(r=>setTimeout(r,900));try{await f()}finally{s.kill();await new Promise(r=>s.on('exit',r))}};
const readable=()=>fs.readdirSync(dir).some(f=>fs.readFileSync(dir+'/'+f).includes('OLD-PLAINTEXT'));
(async()=>{try{let id;
 await run(base,async()=>{await c('login',{email:'a@x.test',password:'test-password-1'});await c('users',{name:'D',email:'d@x.test',password:'test-password-1',roles:['doctor']});await c('login',{email:'d@x.test',password:'test-password-1'});id=(await c('patients',{name:'P',email:'p@x.test',password:'test-password-1',history:'OLD-PLAINTEXT'})).id});
 assert(readable());
 await run({...base,DATA_KEY:'ab'.repeat(32)},async()=>assert.equal((await c('patients/'+id)).history,'OLD-PLAINTEXT'));
 assert(!readable());console.log('PASS: upgrade encrypts existing data')}catch(e){console.error('FAIL',e.message);process.exitCode=1}})();
