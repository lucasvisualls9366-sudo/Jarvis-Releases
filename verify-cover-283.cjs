const a=require('./pack/node_modules/@electron/asar'),fs=require('fs'),path=require('path'),crypto=require('crypto'),assert=require('node:assert/strict'),http=require('http'),{chromium}=require('./pack/node_modules/playwright-core');
const digest=b=>crypto.createHash('sha256').update(b).digest('hex'),app='verify-app/resources/app.asar';
const read=p=>a.extractFile(app,path.normalize(p));
(async()=>{
assert.equal(digest(fs.readFileSync(app)),digest(fs.readFileSync('app/resources/app.asar')));
assert.equal(JSON.parse(read('package.json')).version,'2.1.283');
const chunk=read('dist/assets/JarvisGamesSection-CV4gU3FD.js').toString();
const match=chunk.match(/"battle-royale":"(\/games\/fortzone-cover\.webp\?v=2\.5\.6-283)"/);
assert(match,'Capa deve ser obtida a partir do componente real');
const url=match[1], asset=read('dist'+url.split('?')[0]);
assert(asset.equals(fs.readFileSync('cover.webp')));
assert(read('dist/games/battle-royale-cover.png').equals(fs.readFileSync('cover.png')));
const server=http.createServer((req,res)=>{
 if(req.url==='/'){res.setHeader('Content-Type','text/html');res.end('<!doctype html><meta charset="utf-8"><article style="background:#090d12;color:white;display:flex;width:420px;height:224px"><img style="width:168px;height:224px;object-fit:cover" src="'+url+'" alt="FORTZONE"><h2>FORTZONE</h2></article>');}
 else if(req.url===url){res.writeHead(200,{'Content-Type':'image/webp','Cache-Control':'no-cache'});res.end(asset);}
 else{res.writeHead(404);res.end();}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
let b;try{
 try{b=await chromium.launch({channel:'chrome',headless:true});}catch{b=await chromium.launch({channel:'msedge',headless:true});}
 const p=await b.newPage();const response=p.waitForResponse(r=>new URL(r.url()).pathname==='/games/fortzone-cover.webp');
 await p.goto('http://127.0.0.1:'+server.address().port);
 const r=await response;
 assert.equal(r.status(),200);
 assert.equal(digest(await r.body()),digest(asset));
 const img=p.locator('article img');await img.evaluate(el=>el.decode());
 const size=await img.evaluate(el=>({width:el.naturalWidth,height:el.naturalHeight,src:el.getAttribute('src')}));
 assert(size.width>=700&&size.height>=900&&size.src===url);
 console.log('Referência real do cartão:',url,'Imagem WebP decodificada no navegador:',size.width,size.height,'SHA256',digest(asset));
}finally{if(b)await b.close();server.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
