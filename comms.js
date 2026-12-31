// Email queue kept in each organization's database, plus authenticator-app (TOTP) codes.
const crypto=require('crypto');
// To add a provider, add an entry that returns the provider's message id.
const SENDERS={async resend(m){const r=await fetch(process.env.EMAIL_URL||'https://api.resend.com/emails',{method:'POST',signal:AbortSignal.timeout(20000),
 headers:{authorization:'Bearer '+process.env.RESEND_API_KEY,'content-type':'application/json','idempotency-key':m.key},body:JSON.stringify({from:process.env.EMAIL_FROM,to:[m.recipient],subject:m.subject,text:m.body})});
 if(!r.ok)throw Error('Provider error '+r.status);return(await r.json()).id}};
const enabled=()=>!!(process.env.RESEND_API_KEY&&process.env.EMAIL_FROM);
const B32='ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
const secret=()=>[...crypto.randomBytes(32)].map(b=>B32[b%32]).join('');
function code(s,step){const bits=[...s].map(c=>B32.indexOf(c).toString(2).padStart(5,'0')).join(''),key=Buffer.from(bits.match(/.{8}/g).map(b=>parseInt(b,2))),msg=Buffer.alloc(8);msg.writeBigUInt64BE(BigInt(step));
 const h=crypto.createHmac('sha1',key).update(msg).digest(),o=h[19]&15;return String((h.readUInt32BE(o)&0x7fffffff)%1e6).padStart(6,'0')}
module.exports=({q,one,run,cur})=>{
 const queue=(to,subject,body)=>enabled()&&to&&run('insert into outbox(key,recipient,subject,body) values(?,?,?,?)',crypto.randomUUID(),to,subject,require('./vault').seal(body));
 // Claiming a row is a single update, so two runs cannot send the same message.
 async function deliver(){if(!enabled())return;const st=cur();
  run("update outbox set status='queued' where status='sending' and next_at<datetime('now','-10 minutes')");
  for(const m of q("select * from outbox where status='queued' and next_at<=datetime('now') limit 20")){
   if(!run("update outbox set status='sending',next_at=datetime('now') where id=? and status='queued'",m.id).changes)continue;
   try{const id=await SENDERS.resend(m);run("update outbox set status='accepted',provider_id=?,body='',error=null where id=?",id,m.id)}
   catch(e){const n=m.attempts+1,wait=(+process.env.EMAIL_RETRY_SEC||60)*2**m.attempts;run("update outbox set status=?,attempts=?,error=?,next_at=datetime('now',?) where id=?",n>=5?'failed':'queued',n,e.message,'+'+wait+' seconds',m.id);if(n>=5)run("update outbox set body='' where id=?",m.id)}}}
 // Returns true once per code: the used time step is remembered to stop replay.
 function checkCode(u,value){const now=Math.floor(Date.now()/30000);for(const step of [now-1,now,now+1])if(step>(u.totp_step||0)&&code(u.totp,step)===String(value)){run('update users set totp_step=? where id=?',step,u.id);return true}return false}
 return{queue,deliver,checkCode,secret,enabled}};
module.exports.code=code;
