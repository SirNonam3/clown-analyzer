// usage: node opstats.js <games.pgn.zst> <openings.json> <out.json>
// Counts, for every position in the opening book, how many games reached it and how they ended.
const fs=require('fs'), zlib=require('zlib'), readline=require('readline');
const [,, src, bookPath, out]=process.argv;
const book=JSON.parse(fs.readFileSync(bookPath,'utf8'));
const root={c:{},s:[0,0,0]};
for(const row of book){ const line=row[2]; let nd=root; for(const s of line.split(' ')){ nd=nd.c[s]||(nd.c[s]={c:{},s:[0,0,0]}); } }
const strip=s=>s.replace(/[+#?!]/g,'');
let games=0, res=-1, used=0;
const onLine=l=>{
  if(l.startsWith('[Result "')){ res=l.startsWith('[Result "1-0')?0:l.startsWith('[Result "1/2')?1:l.startsWith('[Result "0-1')?2:-1; return; }
  if(!l.startsWith('1. '))return;
  games++; if(res<0)return;
  const head=l.length>600?l.slice(0,600):l;
  const toks=head.replace(/\{[^}]*\}?/g,' ').split(/\s+/);
  let nd=root, any=false; root.s[res]++;
  for(const t of toks){
    if(!t||/^\d+\.+$/.test(t))continue;
    if(/^(1-0|0-1|1\/2-1\/2|\*)$/.test(t))break;
    nd=nd.c[strip(t)]; if(!nd)break;
    nd.s[res]++; any=true;
  }
  if(any)used++; res=-1;
  if(games%500000===0)console.error(games);
};
const finish=()=>{
  let nodes=0, kept=0;
  const pack=nd=>{ const o={}; for(const k of Object.keys(nd.c)){ const ch=nd.c[k]; nodes++; const n=ch.s[0]+ch.s[1]+ch.s[2]; if(n<20)continue; kept++;
      const kids=pack(ch); o[k]=Object.keys(kids).length?[ch.s[0],ch.s[1],ch.s[2],kids]:[ch.s[0],ch.s[1],ch.s[2]]; } return o; };
  const data={src:'Lichess rated games, June 2015 (database.lichess.org, CC0)',games:root.s[0]+root.s[1]+root.s[2],t:pack(root)};
  fs.writeFileSync(out,JSON.stringify(data));
  console.log(JSON.stringify({games,counted:data.games,used,nodes,kept,bytes:fs.statSync(out).size,root:root.s}));
};

// the file is a chain of zstd frames, each preceded by a 12-byte marker holding the frame's size
const fd=fs.openSync(src,'r'); let pos=0, carry='', hdr=Buffer.alloc(12);
for(;;){
  if(fs.readSync(fd,hdr,0,12,pos)<12)break;
  if(hdr.readUInt32LE(0)!==0x184D2A50||hdr.readUInt32LE(4)!==4)throw new Error('unexpected block at '+pos);
  const n=hdr.readUInt32LE(8), buf=Buffer.alloc(n); fs.readSync(fd,buf,0,n,pos+12); pos+=12+n;
  const txt=carry+zlib.zstdDecompressSync(buf).toString('latin1'); const lines=txt.split('\n'); carry=lines.pop();
  for(const l of lines)onLine(l);
}
if(carry)onLine(carry); finish();
