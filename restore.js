// Usage (server stopped, target must not exist): BACKUP_KEY=... DB=/path/care.db node restore.js backup-folder
const fs=require('fs'),v=require('./vault'),from=process.argv[2],main=process.env.DB||'care.db',k=v.key('BACKUP_KEY');
if(!from||!k)throw Error('Give the backup folder and set BACKUP_KEY');if(fs.existsSync(main)||fs.existsSync(main+'.orgs'))throw Error(main+' already exists; move it away first');
for(const f of fs.readdirSync(from).filter(f=>f.endsWith('.enc'))){const name=f.slice(0,-4),to=name==='main'?main:main+'.orgs/'+name+'.db';if(name!=='main')fs.mkdirSync(main+'.orgs',{recursive:true});fs.writeFileSync(to,v.decrypt(k,fs.readFileSync(from+'/'+f)),{mode:0o600})}
console.log('Restored to',main);
