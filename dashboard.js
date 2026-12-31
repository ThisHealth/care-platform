// Role dashboards, tasks and backup retention. Every figure is a live query in the signed-in organization's database.
const fs=require('fs'),path=require('path');
module.exports=({on,q,one,run,als,open,slugs,cur,fail,need,patient,notify,vault,platform,setting})=>{
 const rows=(s,...a)=>q(s,...a).map(Object.values),n=(s,...a)=>Object.values(one(s,...a))[0];
 const staff=u=>u.has('records')||fail(403,'You do not have permission');
 // A task is visible only to staff assigned to its patient.
 const SCOPE="from tasks t join patients p on p.id=t.patient_id join users x on x.id=p.user_id join users w on w.id=t.assignee_id where (p.doctor_id=? or p.care_id=?) and p.user_id!=?";
 const mine=(u,id)=>{staff(u);return one('select t.*,p.doctor_id '+SCOPE+' and t.id=?',u.id,u.id,u.id,id)||fail(404,'Task not found')};
 on('GET','tasks',null,u=>{staff(u);return q('select t.*,x.name patient,w.name assignee '+SCOPE+" order by t.status='done',t.priority!='high',t.due",u.id,u.id,u.id).map(t=>({...t,comments:q('select c.body,c.at,a.name from task_comments c join users a on a.id=c.author_id where task_id=? order by c.id',t.id)}))});
 on('POST','patients/(\\d+)/tasks','records',(u,b,id)=>{const p=patient(u,id);if(p.user_id===u.id)fail(403,'You cannot create tasks on your own record');need(b,'title');const to=+b.assignee_id;
  if(![p.doctor_id,p.care_id].includes(to))fail(400,'Assign the task to this patient\'s doctor or care team member');
  run('insert into tasks(patient_id,body,assignee_id,by_id,priority,due,kind) values(?,?,?,?,?,?,?)',id,vault.seal(b.title),to,u.id,b.priority==='high'?'high':'normal',/^\d{4}-\d\d-\d\d$/.test(b.due)?b.due:null,b.kind==='review'?'review':'task');
  if(to!==u.id)notify(to,b.kind==='review'?'A clinical review was requested from you':'A task was assigned to you');return{}});
 on('POST','tasks/(\\d+)',null,(u,b,id)=>{const t=mine(u,id);if(![t.assignee_id,t.by_id,t.doctor_id].includes(u.id))fail(403,'This task is not yours');
  if(!['open','in_progress','done'].includes(b.status))fail(400,'Invalid status');run("update tasks set status=?,done_at=case when ?='done' then datetime('now') end where id=?",b.status,b.status,id);if(t.by_id!==u.id)notify(t.by_id,'A task you created was updated');return{}});
 on('POST','tasks/(\\d+)/comments',null,(u,b,id)=>{const t=mine(u,id);need(b,'body');run('insert into task_comments(task_id,author_id,body) values(?,?,?)',id,u.id,vault.seal(b.body));
  for(const to of new Set([t.assignee_id,t.by_id]))if(to!==u.id)notify(to,'New comment on a task');return{}});

 const root=()=>process.env.BACKUP_DIR,keep=()=>+(process.env.BACKUP_RETENTION_DAYS||35);
 // Only folders made entirely of encrypted backup files are ever touched.
 const backups=()=>!root()||!fs.existsSync(root())?[]:fs.readdirSync(root(),{withFileTypes:true}).filter(d=>d.isDirectory()).map(d=>{const dir=path.join(root(),d.name),f=fs.readdirSync(dir);return f.length&&f.every(x=>x.endsWith('.enc'))&&{name:d.name,dir,expires:fs.statSync(dir).mtimeMs+keep()*864e5}}).filter(Boolean);
 function expire(){if(!(keep()>0))return;for(const b of backups())if(b.expires<Date.now()){fs.rmSync(b.dir,{recursive:true});als.run(open('main'),()=>run('insert into audit(user_id,action) values(null,?)','RETENTION deleted backup '+b.name))}}

 on('GET','dashboard/(-?\\d+)',null,(u,body,tz)=>{const off=(+tz||0)+' minutes',cards={},lists={},card=(k,v)=>cards[k]=v,list=(k,head,r)=>lists[k]={head,rows:r};
  const today="date(a.at,?)=date('now',?)",FOLLOW='follow_up is not null and follow_done is null';
  if(cur().slug==='main'&&u.roles.includes('super_admin')){const orgs=slugs().map(s=>als.run(open(s),()=>({s,name:setting('name','Patient care'),blocked:!!setting('sub_blocked'),users:n('select count(*) from users where active=1'),maxU:+setting('plan_users',0),patients:n('select count(*) from patients'),maxP:+setting('plan_patients',0),
     calls:n("select count(*) from ai_usage where at>=date('now','start of month')"),maxC:+setting('plan_ai_calls',0),cost:n("select round(coalesce(sum(cost),0),4) from ai_usage where at>=date('now','start of month')"),failed:n("select count(*) from outbox where status in ('failed','bounced')"),events:n("select count(*) from audit where (action like 'DENIED%' or action='LOGIN FAILED') and at>=datetime('now','-7 days')"),health:Object.values(one('pragma quick_check'))[0]})));
   const of=(a,b)=>b?a+' of '+b:a+' (no limit)';
   card('Organizations',orgs.length);card('Active',orgs.filter(o=>!o.blocked).length);card('Blocked for non-payment',orgs.filter(o=>o.blocked).length);
   list('Usage against limits (AI this month)',['Organization','Users','Patients','AI calls','AI cost USD'],orgs.map(o=>[o.name,of(o.users,o.maxU),of(o.patients,o.maxP),of(o.calls,o.maxC),o.cost]));
   list('Health and security',['Organization','Database','Failed emails','Sign-in failures and refusals (7 days)'],orgs.map(o=>[o.name,o.health,o.failed,o.events]));
   list('Subscription payments received (INR, by invoice month; refunds excluded)',['Month','Amount'],rows("select substr(at,1,7),sum(amount)/100.0 from saas_invoices where status='paid' group by 1 order by 1 desc limit 12"));
   list('Backups (deleted automatically on expiry)',['Folder','Expires'],backups().map(b=>[b.name,new Date(b.expires).toISOString().slice(0,10)]))}
  if(u.has('users')){card('Patients',n('select count(*) from patients'));card('Active doctors',n("select count(*) from users where active=1 and roles like '%doctor%'"));card('Care team members',n("select count(*) from users where active=1 and roles like '%care_team%'"));
   card("Today's appointments",n("select count(*) from appointments a where status='scheduled' and "+today,off,off));card('Pending follow-ups',n('select count(*) from patients where '+FOLLOW));card('Published AI agents',n("select count(*) from agents where live is not null and coalesce(paused,0)=0"));
   card('Patient AI messages (7 days)',n("select count(*) from messages where role='user' and at>=datetime('now','-7 days')"));card('Progress readings (7 days)',n("select count(*) from readings where at>=datetime('now','-7 days')"));
   card('Payment status',setting('sub_blocked')?'Overdue':'Not blocked');card('AI calls this month / limit',n("select count(*) from ai_usage where at>=date('now','start of month')")+' / '+(setting('plan_ai_calls',0)||'none'))}
  if(u.roles.includes('doctor')||u.roles.includes('care_team')){const who='(p.doctor_id=? or p.care_id=?) and p.user_id!=?',a=[u.id,u.id,u.id],from='from patients p join users x on x.id=p.user_id';
   card('My patients',n(`select count(*) from patients p where ${who}`,...a));card('Open tasks for me',n("select count(*) from tasks where assignee_id=? and status!='done'",u.id));card('Tasks I completed',n("select count(*) from tasks where assignee_id=? and status='done'",u.id));
   list("Today's appointments",['UTC time','Patient','Reason'],rows(`select a.at,x.name,a.reason ${from} join appointments a on a.patient_id=p.id where ${who} and a.status='scheduled' and ${today} order by a.at`,...a,off,off));
   list('Follow-ups: overdue, today and next 14 days',['Date','Patient','When'],rows(`select follow_up,x.name,case when follow_up<date('now',?) then 'Overdue' when follow_up=date('now',?) then 'Today' else 'Upcoming' end ${from} where ${who} and ${FOLLOW} and follow_up<=date('now','+14 days') order by follow_up`,off,off,...a));
   list('Recent progress',['UTC time','Patient','Measure','Value'],rows(`select r.at,x.name,m.name,r.value ${from} join readings r on r.patient_id=p.id join measures m on m.id=r.measure_id where ${who} order by r.id desc limit 10`,...a));
   if(u.roles.includes('doctor')){list('AI suggestions waiting for my review',['Priority','Patient','Suggestion'],rows(`select coalesce(c.priority,'normal'),x.name,c.body ${from} join recs c on c.patient_id=p.id where p.doctor_id=? and c.status='pending' order by c.priority='urgent' desc,c.id`,u.id));
    list('Patient AI activity (7 days)',['Patient','Messages','Latest (UTC)'],rows(`select x.name,count(*),max(m.at) ${from} join messages m on m.patient_id=p.id where p.doctor_id=? and m.role='user' and m.at>=datetime('now','-7 days') group by p.id order by 3 desc`,u.id))}}
  if(u.roles.includes('patient')){const p=one('select * from patients where user_id=?',u.id);if(p){const id=p.id;
   list('Upcoming appointments',['UTC time','Reason'],rows("select at,reason from appointments where patient_id=? and status='scheduled' and julianday(at)>julianday('now') order by at",id));
   card('Care plans',n("select count(*) from notes where patient_id=? and kind='plan'",id));card('Follow-up',p.follow_up&&!p.follow_done?p.follow_up:'None pending');
   list('My AI assistants',['Name'],rows("select json_extract(v.data,'$.name') from agents g join assignments s on s.ref_id=g.id and s.kind='agent' join versions v on v.id=g.live where s.patient_id=? and coalesce(g.paused,0)=0",id));
   list('Latest progress',['Measure','Value','UTC time'],rows('select m.name,r.value,r.at from readings r join measures m on m.id=r.measure_id where patient_id=? order by r.id desc limit 5',id));
   list('Care milestones',['Milestone','Due','Done (UTC)'],rows('select body,due,done_at from milestones where patient_id=? order by due',id));
   list('Recent notifications',['UTC time','Update'],rows('select at,body from notifications where user_id=? order by id desc limit 5',u.id))}}
  return{cards,lists}});
 return{expire}};
