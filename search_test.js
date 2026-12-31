// Semantic retrieval and reminders, with a local stub for the embedding and AI providers.
const {spawn}=require('child_process'),http=require('http'),assert=require('assert');
let system='';const stub=http.createServer(async(q,r)=>{let s='';for await(const c of q)s+=c;const b=JSON.parse(s);
 if(b.input)return r.end(JSON.stringify({data:b.input.map(t=>({embedding:/fibre|roughage/.test(t)?[1,0]:[0,1]}))}));system=b.system;r.end('{"content":[{"type":"text","text":"ok"}]}')}).listen(3995,async()=>{
 const url='http://127.0.0.1:3995',s=spawn('node',['server.js'],{cwd:__dirname,env:{...process.env,REQUIRE_MFA:'0',DB:':memory:',PORT:3994,ADMIN_EMAIL:'a@x.test',ADMIN_PASSWORD:'test-password-1',ANTHROPIC_API_KEY:'t',AI_URL:url,EMBEDDINGS_URL:url,REMIND_MS:'200'}});
 let cookie='';const c=async(p,b)=>{const r=await fetch('http://127.0.0.1:3994/api/'+p,{method:b?'POST':'GET',headers:{cookie,'content-type':'application/json'},body:b&&JSON.stringify(b)});const d=await r.json();assert.equal(r.status,200,p+' '+d.error);cookie=r.headers.get('set-cookie')?.split(';')[0]||cookie;return d};
 try{await new Promise(r=>setTimeout(r,800));await c('login',{email:'a@x.test',password:'test-password-1'});
  for(const t of ['roughage guidance','sleep guidance'])await c('documents',{name:t+'.txt',data:Buffer.from(t).toString('base64')});
  const {id}=await c('agents',{name:'n',description:'d',prompt:'p',model:'claude-sonnet-5-6'});await c(`agents/${id}/test`,{message:'fibre'});
  assert(system.indexOf('roughage')<system.indexOf('sleep'));await c('reindex',{});
  await c('users',{name:'D',email:'d@x.test',password:'test-password-1',roles:['doctor']});await c('login',{email:'d@x.test',password:'test-password-1'});
  const p=await c('patients',{name:'P',email:'p@x.test',password:'test-password-1'});await c(`patients/${p.id}/appointments`,{at:new Date(Date.now()+36e5).toISOString(),reason:'r'});
  await new Promise(r=>setTimeout(r,600));assert.equal((await c('notifications')).filter(n=>n.body.startsWith('Reminder')).length,1);
  console.log('PASS: semantic search and reminders')
 }catch(e){console.error('FAIL',e.message);process.exitCode=1}finally{s.kill();stub.close()}});
