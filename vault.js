// AES-256-GCM. Keys come only from the environment and are never written to disk.
const crypto=require('crypto');
const key=name=>{const k=process.env[name];if(!k)return null;if(!/^[0-9a-f]{64}$/i.test(k))throw Error(name+' must be 64 hex characters');return Buffer.from(k,'hex')};
const encrypt=(k,buf)=>{const iv=crypto.randomBytes(12),c=crypto.createCipheriv('aes-256-gcm',k,iv),d=Buffer.concat([c.update(buf),c.final()]);return Buffer.concat([iv,c.getAuthTag(),d])};
const decrypt=(k,b)=>{const d=crypto.createDecipheriv('aes-256-gcm',k,b.subarray(0,12),{authTagLength:16});d.setAuthTag(b.subarray(12,28));return Buffer.concat([d.update(b.subarray(28)),d.final()])};
const data=key('DATA_KEY');
const seal=t=>data&&t?'enc1:'+encrypt(data,Buffer.from(String(t))).toString('base64'):t;
const old=key('DATA_KEY_OLD'),raw=t=>Buffer.from(t.slice(5),'base64');
const unseal=t=>{try{return decrypt(data,raw(t)).toString()}catch(e){if(!old)throw e;return decrypt(old,raw(t)).toString()}};
const stale=t=>{try{decrypt(data,raw(t));return false}catch{return true}};
const open=r=>{if(r&&data)for(const c of ['history','body','content','totp','totp_new'])if(typeof r[c]==='string'&&r[c].startsWith('enc1:'))try{r[c]=unseal(r[c])}catch{}return r};
module.exports={key,encrypt,decrypt,seal,unseal,stale,open,enabled:!!data};
