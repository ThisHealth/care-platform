// Subscriptions, payments (stub Razorpay), agent versions, organization isolation and backup restore.
const {spawn,execFileSync}=require('child_process'),http=require('http'),assert=require('assert'),crypto=require('crypto'),fs=require('fs');
const sign=(t,k)=>crypto.createHmac('sha256',k).update(t).digest('hex'),dir=fs.mkdtempSync(require('os').tmpdir()+'/saas-');let system='',amount=0;
const stub=http.createServer(async(q,r)=>{let s='';for await(const c of q)s+=c;
 if(q.url==='/orders'){amount=JSON.parse(s).amount;return r.end('{"id":"order_1"}')}
 if(q.url.startsWith('/payments/'))return r.end(JSON.stringify({id:'pay_1',status:'captured',order_id:'order_1',amount}));
 system=JSON.parse(s).system;r.end('{"content":[{"type":"text","text":"ok"}]}')}).listen(3993,async()=>{
 const env={...process.env,REQUIRE_MFA:'0',DB:dir+'/care.db',PORT:3992,ADMIN_EMAIL:'a@x.test',ADMIN_PASSWORD:'test-password-1',ANTHROPIC_API_KEY:'t',AI_URL:'http://127.0.0.1:3993',RAZORPAY_URL:'http://127.0.0.1:3993',RAZORPAY_KEY_ID:'k',RAZORPAY_KEY_SECRET:'sec',RAZORPAY_WEBHOOK_SECRET:'hook',DATA_KEY:'ab'.repeat(32),BACKUP_KEY:'cd'.repeat(32)};
 const s=spawn('node',['server.js'],{cwd:__dirname,env});
 const client=async(email,org)=>{let cookie='';const c=async(p,b,want=200,h={})=>{const r=await fetch('http://127.0.0.1:3992/api/'+p,{method:b?'POST':'GET',headers:{cookie,'content-type':'application/json',...h},body:b&&(typeof b==='string'?b:JSON.stringify(b))});const d=await r.json();assert.equal(r.status,want,p+' '+d.error);cookie=r.headers.get('set-cookie')?.split(';')[0]||cookie;return d};if(email)await c('login',{email,org,password:'test-password-1'});return c};
 try{await new Promise(r=>setTimeout(r,900));const op=await client('a@x.test');
  for(const o of ['one','two'])await op('orgs',{slug:o,name:o,email:o+'@x.test',password:'test-password-1'});
  const a=await client('one@x.test','one'),b=await client('two@x.test','two');
  await a('subscription',{plan:'Starter'});assert.equal((await a('subscription')).sub.status,'trialing');
  await a('subscription',{plan:'Professional'});const [inv]=(await a('subscription')).invoices;
  await b(`saas/${inv.id}/order`,{},404);await a('plans',{name:'Free'},403);await a(`saas/${inv.id}/refund`,{},403);assert.equal((await b('subscription')).invoices.length,0);
  await a(`saas/${inv.id}/order`,{});await a(`saas/${inv.id}/verify`,{razorpay_payment_id:'pay_1',razorpay_signature:'bad'},400);
  const body=JSON.stringify({event:'payment.captured',payload:{payment:{entity:{id:'pay_1',order_id:'order_1',amount}}}});
  await op('webhooks/razorpay',body,401,{'x-razorpay-signature':'bad'});
  await a(`saas/${inv.id}/verify`,{razorpay_payment_id:'pay_1',razorpay_signature:sign('order_1|pay_1','sec')});
  const end=(await a('subscription')).sub.period_end;await op('webhooks/razorpay',body,200,{'x-razorpay-signature':sign(body,'hook')});
  const now=await a('subscription');assert.equal(now.sub.period_end,end);assert.equal(now.invoices[0].status,'paid');
  await op(`saas/${inv.id}/refund`,{});assert.equal((await a('subscription')).invoices[0].status,'refund_pending');
  const cfg={name:'n',description:'d',prompt:'version-one',model:'claude-sonnet-5-6'},{id}=await a('agents',cfg);
  for(const status of ['testing','published'])await a(`agents/${id}/status`,{status});
  await a('users',{name:'D',email:'d@x.test',password:'test-password-1',roles:['doctor']});const doc=await client('d@x.test','one');
  const p=await doc('patients',{name:'P',email:'p@x.test',password:'test-password-1'});await doc(`patients/${p.id}/assign`,{kind:'agent',ref_id:id});const pt=await client('p@x.test','one');
  await pt(`patients/${p.id}/consent`,{granted:true,version:1});await a(`agents/${id}`,{...cfg,prompt:'version-two'});await pt(`patients/${p.id}/chat/${id}`,{message:'hi'});assert(system.startsWith('version-one'));
  for(const status of ['testing','published','paused'])await a(`agents/${id}/status`,{status});await a(`agents/${id}`,cfg);await pt(`patients/${p.id}/chat/${id}`,{message:'hi'},404);
  await b(`agents/${id}/rollback`,{version:1},400);
  execFileSync('node',['backup.js',dir+'/bk'],{cwd:__dirname,env,stdio:'ignore'});execFileSync('node',['restore.js',dir+'/bk'],{cwd:__dirname,env:{...env,DB:dir+'/restored.db'},stdio:'ignore'});
  const {DatabaseSync}=require('node:sqlite');assert.equal(new DatabaseSync(dir+'/restored.db.orgs/one.db').prepare('select count(*) n from patients').get().n,1);
  assert(!fs.readFileSync(dir+'/bk/one.enc').includes('SQLite format'));
  console.log('PASS: subscriptions, payment verification, versions, isolation, backup copy')
 }catch(e){console.error('FAIL',e.message);process.exitCode=1}finally{s.kill();stub.close()}});
