// Usage: BACKUP_KEY=... node verify.js backup-folder   Restores to a temporary place and checks integrity.
const fs=require('fs'),{execFileSync}=require('child_process'),{DatabaseSync}=require('node:sqlite');
const tmp=fs.mkdtempSync(require('os').tmpdir()+'/verify-'),main=tmp+'/care.db';
try{execFileSync('node',[__dirname+'/restore.js',process.argv[2]],{env:{...process.env,DB:main},stdio:'ignore'});
 const files=[main,...(fs.existsSync(main+'.orgs')?fs.readdirSync(main+'.orgs').map(f=>main+'.orgs/'+f):[])];
 for(const f of files){const r=new DatabaseSync(f).prepare('pragma integrity_check').get().integrity_check;if(r!=='ok')throw Error(f+': '+r)}
 console.log('Backup OK:',files.length,'database(s)')}finally{fs.rmSync(tmp,{recursive:true,force:true})}
