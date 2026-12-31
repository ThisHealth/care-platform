// Usage: BACKUP_KEY=... node backup.js new-folder   Writes one encrypted file per organization.
const fs=require('fs'),os=require('os'),{DatabaseSync}=require('node:sqlite'),v=require('./vault');
const out=process.argv[2],main=process.env.DB||'care.db',dir=main+'.orgs',k=v.key('BACKUP_KEY');
if(!out||!k)throw Error('Give a folder name and set BACKUP_KEY');fs.mkdirSync(out,{recursive:true});
const files=[['main',main],...(fs.existsSync(dir)?fs.readdirSync(dir).filter(f=>f.endsWith('.db')).map(f=>[f.slice(0,-3),dir+'/'+f]):[])];
const tmp=fs.mkdtempSync(os.tmpdir()+'/bk-');
try{for(const [name,src] of files){const t=tmp+'/'+name;new DatabaseSync(src,{readOnly:true}).prepare('vacuum into ?').run(t);fs.writeFileSync(out+'/'+name+'.enc',v.encrypt(k,fs.readFileSync(t)),{mode:0o600})}}finally{fs.rmSync(tmp,{recursive:true,force:true})}
console.log('Saved',files.length,'encrypted database(s) to',out);
