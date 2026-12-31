// Organization subscriptions and Razorpay. Plans, subscriptions and invoices live in the main database.
const crypto=require('crypto');
module.exports=({on,q,one,run,als,open,cur,fail,platform,setting,tell})=>{
 const main=f=>als.run(open('main'),f),inOrg=(s,f)=>als.run(open(s),f),DAY=864e5,iso=t=>new Date(t).toISOString();
 const put=(k,v)=>run('insert or replace into settings values(?,?)',k,String(v));
 const apply=(org,p)=>inOrg(org,()=>{put('plan_users',p.users);put('plan_patients',p.patients);put('plan_ai_calls',p.max_calls);put('sub_blocked','')});
 const plan=n=>main(()=>one('select * from plans where name=?',n))||fail(400,'Unknown plan');
 const sub=org=>main(()=>one('select * from subs where org=?',org));
 const save=s=>main(()=>run('insert or replace into subs values(?,?,?,?,?,?,?)',s.org,s.plan,s.cycle,s.status,s.period_start,s.period_end,s.trial_used));
 const add=(t,c)=>{const d=new Date(t);c==='annual'?d.setUTCFullYear(d.getUTCFullYear()+1):d.setUTCMonth(d.getUTCMonth()+1);return d.toISOString()};
 const bill=(org,p,cycle,amount)=>main(()=>{run("update saas_invoices set status='void' where org=? and status='due'",org);run('insert into saas_invoices(org,plan,cycle,amount) values(?,?,?,?)',org,p,cycle,amount)});
 const tenant=()=>cur().slug==='main'?fail(400,'The platform organization has no subscription'):cur().slug;
 async function razorpay(path,body){const {RAZORPAY_KEY_ID:id,RAZORPAY_KEY_SECRET:key}=process.env;if(!id||!key)fail(503,'Online payment is not configured');
  const r=await fetch((process.env.RAZORPAY_URL||'https://api.razorpay.com/v1')+path,{method:body?'POST':'GET',signal:AbortSignal.timeout(20000),headers:{authorization:'Basic '+Buffer.from(id+':'+key).toString('base64'),'content-type':'application/json'},body:body&&JSON.stringify(body)}).catch(()=>fail(502,'The payment provider did not respond'));
  if(!r.ok)fail(502,'The payment provider returned an error ('+r.status+')');return r.json()}
 const signed=(text,sig,secret)=>{const a=Buffer.from(crypto.createHmac('sha256',secret).update(text).digest('hex')),b=Buffer.from(String(sig));return a.length===b.length&&crypto.timingSafeEqual(a,b)};
 function paid(inv,payment){if(!main(()=>run("update saas_invoices set status='paid',payment_id=? where id=? and status in ('due','void')",payment,inv.id).changes))return;
  const old=sub(inv.org),now=Date.now(),from=old?.plan===inv.plan&&old.status!=='trialing'&&Date.parse(old.period_end)>now?old.period_end:iso(now);
  apply(inv.org,plan(inv.plan));save({org:inv.org,plan:inv.plan,cycle:inv.cycle,status:'active',period_start:from,period_end:add(from,inv.cycle),trial_used:1});inOrg(inv.org,()=>tell('Payment received','We received your subscription payment of INR '+(inv.amount/100).toFixed(2)+'. Invoice '+inv.id+'.'))}
 const mine=id=>{const org=tenant();return main(()=>one('select * from saas_invoices where id=? and org=?',id,org))||fail(404,'Invoice not found')};

 on('GET','subscription','settings',()=>{const org=cur().slug;return main(()=>({sub:one('select * from subs where org=?',org)||null,plans:q('select * from plans order by monthly'),
  invoices:org==='main'?q('select * from saas_invoices order by id desc'):q('select * from saas_invoices where org=? order by id desc',org)}))});
 on('POST','subscription','settings',(u,b)=>{const org=tenant(),p=plan(b.plan),cycle=b.cycle==='annual'?'annual':'monthly',old=sub(org);
  const n=one("select (select count(*) from users where active=1) users,(select count(*) from patients) patients");
  if((p.users&&n.users>p.users)||(p.patients&&n.patients>p.patients))fail(400,'Current usage is above that plan\'s limits');
  const s={org,plan:p.name,cycle,period_start:iso(Date.now()),trial_used:old?.trial_used||0};
  if(!p[cycle]){if(old?.status==='active')fail(400,'Cancel first; the free plan starts when the paid period ends');apply(org,p);save({...s,status:'active',period_end:null});main(()=>run("update saas_invoices set status='void' where org=? and status='due'",org))}
  else if(!s.trial_used){apply(org,p);save({...s,status:'trialing',period_end:iso(Date.now()+14*DAY),trial_used:1})}
  else bill(org,p.name,cycle,p[cycle]);return{}});
 on('POST','subscription/cancel','settings',()=>{const org=tenant(),s=sub(org)||fail(400,'No subscription');save({...s,status:'cancelled'});main(()=>run("update saas_invoices set status='void' where org=? and status='due'",org));return{}});
 on('POST','plans',null,(u,b)=>{platform(u);const v=['monthly','annual','users','patients','included_calls','max_calls','extra_call'].map(k=>{const n=Math.round(Number(b[k]));return n>=0?n:fail(400,k+' must be zero or more')});
  if(!b.name?.trim())fail(400,'Plan name is required');run('insert or replace into plans values(?,?,?,?,?,?,?,?)',b.name.trim(),...v);return{}});
 on('POST','saas/(\\d+)/order','settings',async(u,b,id)=>{const i=mine(id);if(i.status!=='due')fail(400,'This invoice is not due');
  const order=i.order_id||(await razorpay('/orders',{amount:i.amount,currency:'INR',receipt:'inv-'+i.id})).id;main(()=>run('update saas_invoices set order_id=? where id=?',order,i.id));return{order,amount:i.amount,key:process.env.RAZORPAY_KEY_ID}});
 on('POST','saas/(\\d+)/verify','settings',async(u,b,id)=>{const i=mine(id);if(!i.order_id||!signed(i.order_id+'|'+b.razorpay_payment_id,b.razorpay_signature,process.env.RAZORPAY_KEY_SECRET||''))fail(400,'Payment could not be verified');
  const p=await razorpay('/payments/'+encodeURIComponent(b.razorpay_payment_id));if(p.status!=='captured'||p.order_id!==i.order_id||p.amount!==i.amount)fail(409,'Payment is not captured yet. It will update when the provider confirms it.');paid(i,p.id);return{}});
 on('POST','saas/(\\d+)/refund',null,async(u,b,id)=>{platform(u);const i=one("select * from saas_invoices where id=? and status='paid'",id)||fail(400,'Only paid invoices can be refunded');
  if(!run("update saas_invoices set status='refund_pending' where id=? and status='paid'",id).changes)fail(409,'Already being refunded');
  try{await razorpay('/payments/'+i.payment_id+'/refund',{amount:i.amount})}catch(e){run("update saas_invoices set status='paid' where id=?",id);throw e}return{}});

 return{
  webhook(raw,sig){const secret=process.env.RAZORPAY_WEBHOOK_SECRET;if(!secret||!signed(raw,sig,secret))fail(401,'Invalid signature');
   const e=JSON.parse(raw),p=e.payload?.payment?.entity,r=e.payload?.refund?.entity;
   main(()=>{if(e.event==='refund.processed')return run("update saas_invoices set status='refunded' where payment_id=? and amount=?",r.payment_id,r.amount);
    const i=p&&one('select * from saas_invoices where order_id=?',p.order_id);if(!i)return;
    if(['payment.captured','order.paid'].includes(e.event)&&p.amount===i.amount)paid(i,p.id);
    if(e.event==='payment.failed')run("update saas_invoices set failures=failures+1 where id=? and status='due'",i.id)});return{}},
  renew(){for(const s of main(()=>q('select * from subs where period_end is not null'))){const end=Date.parse(s.period_end);if(end>Date.now())continue;
   if(s.status==='cancelled'){const free=plan('Free');apply(s.org,free);save({...s,plan:'Free',status:'active',period_end:null})}
   else if(s.status!=='past_due'){const p=plan(s.plan),calls=inOrg(s.org,()=>one('select count(*) n from ai_usage where at>=datetime(?) and at<datetime(?)',s.period_start,s.period_end).n);
    const extra=s.status==='trialing'?0:Math.max(0,calls-p.included_calls*(s.cycle==='annual'?12:1))*p.extra_call;bill(s.org,p.name,s.cycle,p[s.cycle]+extra);save({...s,status:'past_due'});inOrg(s.org,()=>tell('Subscription renewal due','Sign in to pay your renewal invoice.'))}
   else if(Date.now()>end+7*DAY)inOrg(s.org,()=>put('sub_blocked','1'))}}}};
