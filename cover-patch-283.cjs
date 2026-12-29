const fs=require('fs'), path=require('path'), crypto=require('crypto');
const asar=require('./pack/node_modules/@electron/asar');
const {getCurrentFuseWire,FuseV1Options}=require('./pack/node_modules/@electron/fuses');
const assert=require('node:assert/strict');
const sha=b=>crypto.createHash('sha256').update(b).digest('hex');
(async()=>{
const exe='app/JARVIS.exe', file='app/resources/app.asar', tmp=file+'.patched';
// Preserve the original executable and security fuses, including ASAR integrity enforcement.
const fuses=await getCurrentFuseWire(exe);
console.log('Fuses',fuses);
const integrity=fuses[FuseV1Options.EnableEmbeddedAsarIntegrityValidation];
assert(integrity===48,'ASAR integrity enabled or unknown; refusing to invalidate executable binding');
const raw=fs.readFileSync(file);
const headerSize=raw.readUInt32LE(4), jsonSize=raw.readUInt32LE(12), dataStart=8+headerSize;
const root=JSON.parse(raw.subarray(16,16+jsonSize).toString());
const files=[];
function visit(obj,dir=''){for(const [name,v] of Object.entries(obj.files||{})){const p=dir+name;if(v.files)visit(v,p+'/');else if(!v.unpacked&&v.offset!==undefined)files.push([p,v]);}}
visit(root);
const changed=new Map();
const cover='dist/games/fortzone-cover.webp';
const realChunk='dist/assets/JarvisGamesSection-CV4gU3FD.js';
const oldUrl='/games/fortzone-cover.webp',newUrl=oldUrl+'?v=2.5.6-283';
const oldChunk=asar.extractFile(file,path.normalize(realChunk)).toString();
assert.equal(oldChunk.split('"battle-royale":"'+oldUrl+'"').length,2,'Expected one real FORTZONE mapping');
changed.set(realChunk,Buffer.from(oldChunk.replace('"battle-royale":"'+oldUrl+'"','"battle-royale":"'+newUrl+'"')));
const sharp=require('./pack/node_modules/sharp');
const webp=await sharp('cover.png').webp({quality:95}).toBuffer();
const metadata=await sharp(webp).metadata();assert.equal(metadata.format,'webp');assert(metadata.width>=700&&metadata.height>=900);fs.writeFileSync('cover.webp',webp);
assert(asar.extractFile(file,path.normalize('dist/games/battle-royale-cover.png')).equals(fs.readFileSync('cover.png')),'PNG fallback must already be the approved image');
const oldPkg=JSON.parse(asar.extractFile(file,'package.json'));assert.equal(oldPkg.version,'2.1.282');
changed.set('package.json',Buffer.from(JSON.stringify({...oldPkg,version:'2.1.283'},null,2)+'\n'));
changed.set(cover,webp);
assert(changed.get(cover).toString('ascii',8,12)==='WEBP');
assert.equal(files.filter(([p])=>changed.has(p)).length,3);
const hashes=new Map(), body=[];
let outSize=0;
for(const [p,v] of files.sort((a,b)=>Number(a[1].offset)-Number(b[1].offset))){
  const start=dataStart+Number(v.offset), old=raw.subarray(start,start+v.size);
  assert.equal(old.length,v.size);
  const b=changed.get(p)||old;
  if(changed.has(p)&&v.integrity){const bs=v.integrity.blockSize||4194304,blocks=[];for(let i=0;i<b.length;i+=bs)blocks.push(sha(b.subarray(i,i+bs)));if(!b.length)blocks.push(sha(b));v.integrity={algorithm:'SHA256',hash:sha(b),blockSize:bs,blocks};}
  v.offset=String(outSize);v.size=b.length;outSize+=b.length;body.push(b);hashes.set(p,sha(b));
}
const j=Buffer.from(JSON.stringify(root)),padded=Math.ceil((4+j.length)/4)*4,head=Buffer.alloc(8+4+padded);
head.writeUInt32LE(4,0);head.writeUInt32LE(4+padded,4);head.writeUInt32LE(padded,8);head.writeUInt32LE(j.length,12);j.copy(head,16);
const fd=fs.openSync(tmp,'w');fs.writeSync(fd,head);for(const b of body)fs.writeSync(fd,b);fs.closeSync(fd);
for(const [p,digest] of hashes)assert.equal(sha(asar.extractFile(tmp,path.normalize(p))),digest,p);
assert.equal(JSON.parse(asar.extractFile(tmp,'package.json')).version,'2.1.283');
assert(asar.extractFile(tmp,path.normalize(cover)).equals(changed.get(cover)));
assert(asar.extractFile(tmp,path.normalize(realChunk)).toString().includes('"battle-royale":"'+newUrl+'"'));
fs.renameSync(tmp,file);
console.log('Capa e versão alteradas. Conteúdo intacto de',hashes.size-3,'arquivos ASAR conferido por SHA-256.');
})().catch(e=>{console.error(e);process.exitCode=1});
