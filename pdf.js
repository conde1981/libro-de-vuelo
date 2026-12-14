function crearPDF(V, profile, period){
 const paginas=[];let p,y;
 const NAVY='.039 .094 .212',AZUL='.141 .282 .541',CLARO='.933 .949 .980',CELESTE='.859 .906 1',GRIS='.36 .42 .52',TINTA='.08 .11 .18',BLANCO='1 1 1';
 const limpio=s=>String(s??'').replace(/[‘’]/g,"'").replace(/[“”]/g,'"').replace(/[–—]/g,'-').replace(/\s+/g,' ').replace(/[^\x20-\x7e\xa0-\xff]/g,'?');
 const ancho=(s,n)=>[...s].reduce((a,c)=>a+(/[ijlI.,:;'|! ]/.test(c)?.28:/[frt()\/-]/.test(c)?.35:/[mwMW]/.test(c)?.87:/[A-ZÁÉÍÓÚÑ]/.test(c)?.7:.56),0)*n;
 const caja=(x,yy,w,a,c)=>p.push(`${c} rg ${x} ${yy} ${w} ${a} re f`);
 const txt=(s,x,yy,n=8,c=TINTA,b=false)=>p.push(`BT ${c} rg /F${b?2:1} ${n} Tf ${x} ${yy} Td (${limpio(s).replace(/[\\()]/g,'\\$&')}) Tj ET`);
 const redondo=(x,yy,w,a,r,c)=>{const k=r*.45;p.push(`${c} rg ${x+r} ${yy} m ${x+w-r} ${yy} l ${x+w-k} ${yy} ${x+w} ${yy+k} ${x+w} ${yy+r} c ${x+w} ${yy+a-r} l ${x+w} ${yy+a-k} ${x+w-k} ${yy+a} ${x+w-r} ${yy+a} c ${x+r} ${yy+a} l ${x+k} ${yy+a} ${x} ${yy+a-k} ${x} ${yy+a-r} c ${x} ${yy+r} l ${x} ${yy+k} ${x+k} ${yy} ${x+r} ${yy} c f`)};
 function icono(x,yy,s){
  const k=s/100;p.push(`q ${k} 0 0 ${k} ${x} ${yy} cm`);
  redondo(0,0,100,100,23,AZUL);redondo(22,14,58,72,7,CELESTE);caja(31,14,3,72,AZUL);
  p.push(`${NAVY} RG 4 w 1 J 44 63 m 68 39 l 68 63 m 44 39 l S`);
  for(const cx of [44,68])for(const cy of [39,63])redondo(cx-6,cy-6,12,12,6,NAVY);
  redondo(50,45,12,12,6,NAVY);for(const r of [24,37,50,63,76]){redondo(25,r-3,6,6,3,NAVY);redondo(14,r-2.5,15,5,2.5,CELESTE)}p.push('Q');
 }
 const nueva=()=>{p=[];paginas.push(p);const primera=paginas.length==1,a=primera?86:40;
  caja(0,595-a,842,a,NAVY);icono(30,595-a+(primera?16:7),primera?54:26);
  txt('Libro de vuelo UAS',primera?100:66,primera?545:571,primera?24:12,BLANCO,true);
  if(primera){txt(period,100,527,10,CELESTE);txt('Generado el '+new Date().toLocaleDateString('es-ES'),690,545,9,CELESTE)}
  y=595-a-18};
 nueva();
 const sum = key => V.reduce((total, flight) => total + (Number(flight[key]) || 0), 0);
 [['Tiempo de vuelo', hm(sum('min'))], ['Vuelos', V.length], ['Aterrizajes de día', sum('day')], ['Aterrizajes de noche', sum('night')]].forEach(([n,v],i)=>{const x=30+i*198;redondo(x,y-50,188,50,8,CLARO);txt(n,x+12,y-17,8,GRIS);txt(String(v),x+12,y-40,18,NAVY,true)});
 y-=74;txt('Piloto: '+(profile.name || '________________'),30,y,9,GRIS);txt('TIP: '+(profile.tip || '________________'),420,y,9,GRIS);txt('Firma: ____________________',630,y,9,GRIS);y-=30;
 const W=[57,108,93,45,78,41,34,40,145,141];
 const C=['Fecha','Lugar','Marca y modelo','Cat. UAS','Matrícula','Min','Día','Noche','Actividad y condiciones','Observaciones'];
 const partir=(s,w)=>{const l=[''];for(const pal of limpio(s).split(' ')){let u=l[l.length-1],q=u?u+' '+pal:pal;if(ancho(q,7.5)<=w){l[l.length-1]=q;continue}if(u)l.push('');for(const ch of pal){if(ancho(l[l.length-1]+ch,7.5)>w)l.push('');l[l.length-1]+=ch}}return l};
 const cabecera=()=>{caja(30,y-6,782,18,AZUL);let x=30;C.forEach((c,i)=>{txt(c,x+3,y,7.5,BLANCO,true);x+=W[i]});y-=18};
 cabecera();
 const ordered = [...V].sort((a,b)=>a.date.localeCompare(b.date));
 ordered.forEach((v,n)=>{
  const notes = [v.notes, v.review && 'Pendiente: '+v.review].filter(Boolean).join(' / ');
  const values = [v.date.split('-').reverse().join('/'),v.place,v.aircraft,v.category,v.registration,v.min,v.day,v.night,v.activity,notes];
  const cells = values.map((value,i)=>partir(value,W[i]-6));
  const lines = Math.max(...cells.map(cell=>cell.length));
  let offset=0;
  while(offset<lines){
   if(y-16<45 || (offset===0 && y-lines*10-6<45 && lines<=42)){nueva();cabecera()}
   const pageLines=Math.floor((y-51)/10);
   const length=Math.min(pageLines, lines-offset);
   const height=length*10+6;
   if(n%2)caja(30,y+12-height,782,height,CLARO);
   let x=30;
   cells.forEach((cell,i)=>{cell.slice(offset,offset+length).forEach((value,j)=>txt(value,x+3,y-j*10,7.5));x+=W[i]});
   y-=height;offset+=length;
  }
 });
 function barras(titulo,filas){
  if(y<100)nueva();y-=14;txt(titulo,30,y,13,NAVY,true);y-=20;
  const max=Math.max(1,...filas.map(x=>x.m));
  for(const x of filas){if(y<45){nueva();txt(titulo,30,y,13,NAVY,true);y-=20}
   txt(partir(x.e,180)[0],30,y,9);redondo(220,y-2,380,10,4,CLARO);if(x.m)redondo(220,y-2,Math.max(8,380*x.m/max),10,4,AZUL);
   txt(hm(x.m),615,y,9,NAVY,true);txt(`${x.v} vuelos, ${x.a} aterr.`,700,y,8,GRIS);y-=17}
 }
 const groups = aggregate(V, flight=>flight.aircraft || 'Sin aeronave');
 barras('Totales por aeronave', groups.map(group=>({e:group.label,m:group.minutes,v:group.count,a:group.day+group.night})));
 const o=['<</Type/Catalog/Pages 2 0 R>>','',...['Helvetica','Helvetica-Bold'].map(f=>`<</Type/Font/Subtype/Type1/BaseFont/${f}/Encoding/WinAnsiEncoding>>`)];
 const hijos=paginas.map((c,i)=>{p=c;txt('Libro de vuelo UAS',30,20,7,GRIS);txt(`Página ${i+1} de ${paginas.length}`,760,20,7,GRIS);const n=o.length+1,q=c.join('\n');o.push(`<</Type/Page/Parent 2 0 R/MediaBox[0 0 842 595]/Resources<</Font<</F1 3 0 R/F2 4 0 R>>>>/Contents ${n+1} 0 R>>`,`<</Length ${q.length}>>\nstream\n${q}\nendstream`);return n+' 0 R'});
 o[1]=`<</Type/Pages/Kids[${hijos.join(' ')}]/Count ${hijos.length}>>`;
 let d='%PDF-1.4\n';const pos=o.map((x,i)=>{const a=d.length;d+=`${i+1} 0 obj\n${x}\nendobj\n`;return a});
 const xr=d.length;d+=`xref\n0 ${o.length+1}\n0000000000 65535 f \n`+pos.map(a=>String(a).padStart(10,'0')+' 00000 n \n').join('')+`trailer\n<</Size ${o.length+1}/Root 1 0 R>>\nstartxref\n${xr}\n%%EOF`;
 return Uint8Array.from(d,c=>c.charCodeAt(0));
}
