// Dashboards, task permissions, overdue alerts, dismissal reasons and backup expiry.
const {spawn}=require('child_process'),assert=require('assert'),fs=require('fs');
const dir=fs.mkdtempSync(require('os').tmpdir()+'/dash-'),bk=dir+'/backups';
for(const [name,file] of [['old','main.enc'],['new','main.enc'],['other','notes.txt']]){fs.mkdirSync(bk+'/'+name,{recursive:true});fs.writeFileSync(bk+'/'+name+'/'+file,'x')}
for(const name of ['old','other'])fs.utimesSync(bk+'/'+name,new Date(0),new Date(0));
const s=spawn('node',['server.js'],{cwd:__dirname,stdio:'ignore',env:{...process.env,REQUIRE_MFA:'0',DB:dir+'/care.db',DATA_KEY:'ab'.repeat(32),PORT:3982,REMIND_MS:'300',BACKUP_DIR:bk,ADMIN_EMAIL:'a@x.test',ADMIN_PASSWORD:'test-password-1'}});
const client=async email=>{let cookie='';const c=async(p,b,want=200)=>{const r=await fetch('http://127.0.0.1:3982/api/'+p,{method:b?'POST':'GET',headers:{cookie,'content-type':'application/json'},body:b&&JSON.stringify(b)});const d=await r.json();assert.equal(r.status,want,p+' '+d.error);cookie=r.headers.get('set-cookie')?.split(';')[0]||cookie;return d};await c('login',{email,password:'test-password-1'});return c};
(async()=>{try{await new Promise(r=>setTimeout(r,1200));const admin=await client('a@x.test'),ids={};
 for(const [k,role] of [['d','doctor'],['e','doctor'],['n','care_team']])ids[k]=(await admin('users',{name:k,email:k+'@x.test',password:'test-password-1',roles:[role]})).id;
 const doc=await client('d@x.test'),other=await client('e@x.test'),nurse=await client('n@x.test'),{id}=await doc('patients',{name:'P',email:'p@x.test',password:'test-password-1'}),pt=await client('p@x.test');
 await admin(`patients/${id}/care`,{care_id:ids.n});const task={title:'Call',assignee_id:ids.n,due:'2000-01-01'};
 await doc(`patients/${id}/tasks`,{...task,assignee_id:ids.e},400);await doc(`patients/${id}/tasks`,task);
 await other('tasks/1',{status:'done'},404);await pt('tasks',null,403);await admin('tasks',null,403);assert.equal((await other('tasks')).length,0);
 await nurse('tasks/1/comments',{body:'Left a message'});assert.equal((await doc('tasks'))[0].comments[0].body,'Left a message');
 await new Promise(r=>setTimeout(r,700));assert((await nurse('notifications')).some(n=>n.body==='A task is overdue'));await nurse('tasks/1',{status:'done'});
 assert.equal((await nurse('dashboard/330')).cards['Tasks I completed'],1);assert.equal((await other('dashboard/330')).cards['My patients'],0);
 const a=await admin('dashboard/330');assert.equal(a.cards.Patients,1);assert(!JSON.stringify(a).includes('Call'));
 const p=await pt('dashboard/330');assert(p.lists['Upcoming appointments']&&!p.cards.Patients);await admin('stats/2000-01-01/2099-01-01');
 assert(!fs.existsSync(bk+'/old')&&fs.existsSync(bk+'/new')&&fs.existsSync(bk+'/other'));assert((await admin('audit')).some(x=>x.action.startsWith('RETENTION')));
 console.log('PASS: dashboards, tasks, retention')}catch(e){console.error('FAIL',e.message);process.exitCode=1}finally{s.kill()}})();
