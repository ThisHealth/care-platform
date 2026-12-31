// Text extraction and chunking. PDF needs the pdftotext program (poppler-utils) on the server.
const zlib=require('zlib'),{execFileSync}=require('child_process');
function docx(b){let e=b.length-22;while(e>=0&&b.readUInt32LE(e)!==0x06054b50)e--;
 let p=b.readUInt32LE(e+16);for(let i=0;i<b.readUInt16LE(e+10);i++){const n=b.readUInt16LE(p+28),name=b.toString('utf8',p+46,p+46+n);
  if(name==='word/document.xml'){const o=b.readUInt32LE(p+42),s=o+30+b.readUInt16LE(o+26)+b.readUInt16LE(o+28),d=b.subarray(s,s+b.readUInt32LE(p+20));
   const xml=(b.readUInt16LE(p+10)?zlib.inflateRawSync(d,{maxOutputLength:2e7}):d).toString();
   return xml.replace(/<\/w:p>/g,'\n').replace(/<[^>]+>/g,'').replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&quot;/g,'"').replace(/&amp;/g,'&')}
  p+=46+n+b.readUInt16LE(p+30)+b.readUInt16LE(p+32)}
 throw Error('not a docx')}
exports.chunks=(name,buf)=>{const ext=name.toLowerCase().split('.').pop();
 const text=ext==='pdf'?execFileSync('pdftotext',['-','-'],{input:buf,timeout:30000,maxBuffer:2e7}).toString():ext==='docx'?docx(buf):['txt','md','csv'].includes(ext)?buf.toString():null;
 if(text===null)throw Error('type');return text.replace(/\s+/g,' ').trim().match(/.{1,1200}(\s|$)|.{1,1200}/g)||[]};
