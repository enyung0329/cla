'use strict';
function passportMonthDate(text) {
 const months=['JAN','FEB','MAR','APR','MAY','JUN','JUL','AUG','SEP','OCT','NOV','DEC'];
 const m=text.toUpperCase().match(/(\d{1,2})\s*(JAN|FEB|MAR|APR|MAY|JUN|JUL|AUG|SEP|OCT|NOV|DEC)\s*(\d{4})/);
 if(!m)return '';const value=m[3]+'-'+String(months.indexOf(m[2])+1).padStart(2,'0')+'-'+m[1].padStart(2,'0');return parseBirthday(value)?value:'';
}
function passportBlock(fields) {
 return '[護照資料開始]\n'+[['中文姓名',fields.name],['英文姓名',fields.englishName],['出生日期',fields.birth],['身分證號',fields.id],['護照號碼',fields.passportNo],['性別',fields.gender],['辨識提醒',fields.ocrNote]].filter(([,v])=>v).map(([k,v])=>k+'：'+v).join('\n')+'\n[護照資料結束]';
}
function passportIdCandidate(text) {
 for(const candidate of text.toUpperCase().match(/[A-Z][12]\d{8}/g)||[])if(validateTwId(candidate))return candidate;
 const matches=text.toUpperCase().replace(/\s/g,'').match(/[A-Z0-9]{10}/g)||[];
 for(const token of matches){
  if(/^[A-Z][12]\d{8}$/.test(token)&&validateTwId(token))return token;
  const letters={0:['O','Q','D'],1:['I','L'],2:['Z'],5:['S'],8:['B']};
  const numbers={O:'0',Q:'0',D:'0',I:'1',L:'1',Z:'2',S:'5',B:'8'};
  const suffix=token.slice(1).replace(/[OQDILZSB]/g,c=>numbers[c]);
  const candidates=(letters[token[0]]||[token[0]]).map(c=>c+suffix).filter(c=>/^[A-Z][12]\d{8}$/.test(c)&&validateTwId(c));
  if(candidates.length===1)return candidates[0];
 }
 return '';
}
function passportMrzFields(text) {
 const rows=text.toUpperCase().replace(/[«‹〈]/g,'<').split('\n').map(s=>s.replace(/[^A-Z0-9<]/g,''));
 const digits=s=>s.replace(/[OQDILZSB]/g,c=>({O:'0',Q:'0',D:'0',I:'1',L:'1',Z:'2',S:'5',B:'8'})[c]);
 const check=(s,d)=>/^\d$/.test(d)&&[...s].reduce((sum,c,i)=>sum+(c==='<'?0:/\d/.test(c)?+c:c.charCodeAt(0)-55)*[7,3,1][i%3],0)%10===+d;
 const fields={};
 for(const row of rows){const m=row.match(/([A-Z0-9]{10})TWN([A-Z0-9]{7})[MF<]/);if(!m)continue;const p=digits(m[1].slice(0,9)),pd=digits(m[1][9]),b=digits(m[2].slice(0,6)),bd=digits(m[2][6]);if(!/^\d{9}$/.test(p)||!check(p,pd))continue;fields.passportNo=p;
  if(/^\d{6}$/.test(b)&&check(b,bd)){const yy=+b.slice(0,2),year=yy>new Date().getFullYear()%100?1900+yy:2000+yy;const date=year+'-'+b.slice(2,4)+'-'+b.slice(4,6);if(parseBirthday(date))fields.birth=date;}
  const id=(row.match(/[A-Z][12]\d{8}/g)||[]).find(validateTwId);if(id)fields.id=id;
  const name=rows.map(r=>r.match(/P<TWN([A-Z]+)<<([A-Z]+(?:<[A-Z]+)*)(?:<<|$)/)).find(Boolean);if(name)fields.englishName=name[1]+','+name[2].split('<').join('-');
  break;
 }
 return fields;
}
async function recognizeTaiwanPassport(source,text,worker,base,status,data={}) {
 if(!data.isPassportCandidate&&(!/護照|PASSPORT|P\s*<\s*TWN/i.test(text)||!/TWN|CHINA|中華/i.test(text)))return null;
 status.textContent='偵測到台灣護照，核對護照資料欄位中…';
 let image=source,url;
 if(typeof source==='string'){image=new Image();image.src=source;await image.decode();}
 const width=image.naturalWidth||image.width,height=image.naturalHeight||image.height;
 const lines=(data.blocks||[]).flatMap(b=>(b.paragraphs||[]).flatMap(p=>p.lines||[]));
 const words=lines.flatMap(l=>l.words||[]);
 const sourceSurname=words.find(w=>/^[A-Z]{2,},$/.test(w.text.replace(/^[(']+/,''))&&!/EMERGENCY|SURNAME|NAME/.test(w.text)&&w.bbox.y0>height*.45);
 const sourceLine=sourceSurname?lines.find(l=>l.words.includes(sourceSurname)):null;
 const sourceEnglish=(sourceLine?.text||'').replace(/[—–-]+/g,'-').match(/\b([A-Z]{2,}),\s*([A-Z]+(?:\s*-\s*[A-Z]+)*)/);
 let sourceName=data.sourceName||'';
 if(sourceSurname&&!sourceName){const b=sourceSurname.bbox,h=b.y1-b.y0;sourceName=words.filter(w=>w.confidence>=60&&/^[\u3400-\u9fff]+$/.test(w.text)&&w.bbox.x0>b.x0-width*.25&&w.bbox.x1<=b.x0&&Math.abs((w.bbox.y0+w.bbox.y1-b.y0-b.y1)/2)<h*1.2).sort((a,b)=>a.bbox.x0-b.bbox.x0).map(w=>w.text).join('');if(!/^[\u3400-\u9fff]{2,4}$/.test(sourceName))sourceName='';}
 // Isolate the data page before finding names: the opposite page contains
 // unrelated emergency-contact headings and a repeated passport number.
 if(!data.passportPage&&height>width*1.1){
  const titles=words.filter(w=>/^P?ASSPORT/i.test(w.text)&&w.bbox.x0<width*.45&&w.bbox.x1-w.bbox.x0>width*.08&&w.bbox.y0>height*.2);
  const title=titles.sort((a,b)=>b.bbox.y0-a.bbox.y0)[0];
  const dataNumber=words.filter(w=>/^\d{9}$/.test(w.text)&&w.bbox.x0>width*.4&&w.bbox.y0>height*.4).sort((a,b)=>b.bbox.y0-a.bbox.y0)[0];
  if(title||dataNumber){const top=Math.max(0,title?title.bbox.y0-width*.10:dataNumber.bbox.y0-width*.22),mrz=lines.filter(l=>l.bbox.y0>top&&/(?:P\s*[<«]\s*TWN|\d{9}.?\s*TWN)/i.test(l.text));
   const bottom=mrz.length?Math.min(height,Math.max(...mrz.map(l=>l.bbox.y1))+width*.07):height;
   const page=document.createElement('canvas');page.width=width;page.height=Math.ceil(bottom-top);page.getContext('2d').drawImage(image,0,top,width,bottom-top,0,0,page.width,page.height);
   const precise=await Tesseract.createWorker('chi_tra_best+eng_best',1,{workerPath:base+'worker.min.js',corePath:base,langPath:base,workerBlobURL:false});
   try{status.textContent='已定位護照資料頁，重新核對文字中…';const result=await precise.recognize(page,{}, {blocks:true});return await recognizeTaiwanPassport(page,result.data.text,precise,base,status,{...result.data,passportPage:true,sourceName,sourceEnglish:data.sourceEnglish||(sourceEnglish?sourceEnglish[1]+','+sourceEnglish[2].replace(/\s/g,''):''),sourceMrz:passportMrzFields(text)});}
   finally{page.width=page.height=0;await precise.terminate();}
  }
 }
 const surname=words.find(w=>/^[A-Z]{2,},$/.test(w.text.replace(/^[(']+/,''))&&!['EMERGENCY,','SURNAME,','NAME,'].includes(w.text));
 const englishLine=surname?lines.find(l=>l.words?.includes(surname)):null;
 const number=words.find(w=>/^\d{9}$/.test(w.text)&&w.bbox.x0>width*.35&&(!surname||w.bbox.y0<surname.bbox.y0));
 const baseline=englishLine?.baseline;
 const angle=baseline?Math.max(-.12,Math.min(.12,Math.atan2(baseline.y1-baseline.y0,baseline.x1-baseline.x0))):0;
 const cropPixels=rect=>{const [x,y,w,h]=rect,c=document.createElement('canvas'),scale=Math.min(3,2000/w);c.width=Math.ceil(w*scale);c.height=Math.ceil(h*scale);const ctx=c.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,c.width,c.height);ctx.translate(c.width/2,c.height/2);ctx.scale(scale,scale);ctx.rotate(-angle);ctx.drawImage(image,-(x+w/2),-(y+h/2));return c;};
 const crop=region=>cropPixels([width*region[0],height*region[1],width*region[2],height*region[3]]);
 const eng=await Tesseract.createWorker('eng_best',1,{workerPath:base+'worker.min.js',corePath:base,langPath:base,workerBlobURL:false});
 const fields={name:'',englishName:'',id:'',birth:'',passportNo:'',gender:''};
 const rawMrz={...passportMrzFields(text),...data.sourceMrz};
 try{
  const n=number?.bbox,pw=n?n.x1-n.x0:0,py=n?(n.y0+n.y1)/2:0;
  const read=async(c,mode,white)=>{await eng.setParameters({tessedit_pageseg_mode:mode,tessedit_char_whitelist:white});return (await eng.recognize(c)).data.text.trim();};
  if(number)fields.passportNo=number.text;
  for(const key of ['id','birth']){
   const rect=number?[n.x0-.12*pw,py+(key==='id'?.52:.83)*pw,1.65*pw,.48*pw]:null;
   const c=rect?cropPixels(rect):crop(key==='id'?[.55,.466,.19,.04]:[.55,.52,.2,.045]);
   try{for(const mode of ['6','11']){const value=await read(c,mode,'');fields[key]=key==='id'?passportIdCandidate(value):passportMonthDate(value);if(fields[key])break;}
    if(!fields[key])for(const top of [0,.15,.30,.45,.6]){const strip=document.createElement('canvas');strip.width=c.width;strip.height=Math.ceil(c.height*.36);strip.getContext('2d').drawImage(c,0,c.height*top,c.width,c.height*.36,0,0,strip.width,strip.height);try{for(const mode of ['7','13']){const value=await read(strip,mode,'');fields[key]=key==='id'?passportIdCandidate(value):passportMonthDate(value);if(fields[key])break;}}finally{strip.width=strip.height=0;}if(fields[key])break;}
   }finally{c.width=c.height=0;}
   if(key==='id'&&!fields.id&&number)for(const offset of [.73,.64,.55,.85]){const tight=cropPixels([n.x0-.1*pw,py+offset*pw,1.5*pw,.24*pw]);try{for(const mode of ['7','13']){fields.id=passportIdCandidate(await read(tight,mode,''));if(fields.id)break;}}finally{tight.width=tight.height=0;}if(fields.id)break;}
  }
  if(!fields.id){
   const fast=await Tesseract.createWorker('eng',1,{workerPath:base+'worker.min.js',corePath:base,langPath:base,workerBlobURL:false});
   try{const rectangles=number?[[n.x0-.1*pw,py+.73*pw,1.5*pw,.24*pw],[n.x0-.1*pw,py+.64*pw,1.5*pw,.24*pw]]:[];rectangles.push([width*.55,height*.466,width*.19,height*.04]);
    for(const r of rectangles){const c=cropPixels(r);try{for(const mode of ['13','7']){await fast.setParameters({tessedit_pageseg_mode:mode,tessedit_char_whitelist:'0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ'});fields.id=passportIdCandidate((await fast.recognize(c)).data.text);if(fields.id)break;}}finally{c.width=c.height=0;}if(fields.id)break;}
   }finally{await fast.terminate();}
  }
  const mrzRows=lines.filter(l=>l.bbox.y0>height*.55&&(/P\s*[<«]\s*TWN/i.test(l.text)||/\d{8,}.*TWN/.test(l.text)));
  if(mrzRows.length){const top=Math.max(0,Math.min(...mrzRows.map(l=>l.bbox.y0))-width*.02),bottom=Math.min(height,Math.max(...mrzRows.map(l=>l.bbox.y1))+width*.04);const c=cropPixels([0,top,width,bottom-top]);try{for(const mode of ['6','11']){const value=await read(c,mode,'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789<');const parsed=passportMrzFields(value);Object.assign(fields,parsed);if(parsed.englishName&&parsed.id&&parsed.birth)break;}}finally{c.width=c.height=0;}}
  let nameRect;
  if(surname){const b=surname.bbox,h=b.y1-b.y0;nameRect=[b.x0-h*.25,b.y0-h*2.1,number?pw*.95:width*.18,h*1.95];}
  if(data.passportPage&&number)nameRect=[n.x0-pw*2.1,py+pw*.18,pw*1.05,pw*.25];
  const chinese=await Tesseract.createWorker('chi_tra_best',1,{workerPath:base+'worker.min.js',corePath:base,langPath:base,workerBlobURL:false});
  const c=nameRect?cropPixels(nameRect):crop([.30,.375,.25,.043]);const padded=document.createElement('canvas'),margin=data.passportPage?80:40;padded.width=c.width+margin*2;padded.height=c.height+margin*2;const pc=padded.getContext('2d');pc.fillStyle='#fff';pc.fillRect(0,0,padded.width,padded.height);pc.drawImage(c,margin,margin);
  try{await chinese.setParameters({tessedit_pageseg_mode:'7'});
   const candidates=[],add=async image=>{const r=await chinese.recognize(image),v=(normalizedText(r.data.text).match(/[\u3400-\u9fff]{2,4}/)||[''])[0];if(v)candidates.push({v,confidence:r.data.confidence||0});};
   await add(padded);
   if(data.passportPage){const smaller=document.createElement('canvas');smaller.width=c.width+80;smaller.height=c.height+80;const sc=smaller.getContext('2d');sc.fillStyle='#fff';sc.fillRect(0,0,smaller.width,smaller.height);sc.drawImage(c,40,40);try{await add(smaller);}finally{smaller.width=smaller.height=0;}
    const pixels=pc.getImageData(0,0,padded.width,padded.height);for(let i=0;i<pixels.data.length;i+=4){const grey=(pixels.data[i]+pixels.data[i+1]+pixels.data[i+2])/3;pixels.data[i]=pixels.data[i+1]=pixels.data[i+2]=grey<135?0:255;}pc.putImageData(pixels,0,0);await add(padded);
   }
   const printed=(englishLine?.text||'').replace(/[—–-]+/g,'-').match(/\b[A-Z]{2,},\s*([A-Z]+(?:\s*-\s*[A-Z]+)*)/);
   const roman=rawMrz.englishName||data.sourceEnglish||(printed?'X,'+printed[1].replace(/\s/g,''):'');
   const expected=roman?roman.split(',')[1].split('-').length+1:0;
   const common=/^[陳林黃張李王吳劉蔡楊許鄭謝郭洪邱曾廖賴徐周葉蘇莊呂江何蕭羅高潘簡朱鍾彭游詹胡施沈余盧梁趙顏孫馬翁石]/;
   for(const p of candidates)if(p.v.length===4&&p.v.endsWith('一')&&candidates.some(q=>q.v.length===3&&q.v.slice(1)===p.v.slice(1,3)))p.v=p.v.slice(0,3);
   const score=p=>p.confidence+(expected&&p.v.length===expected?45:0)+(common.test(p.v)?25:0)+candidates.filter(q=>q.v===p.v).length*8;
   candidates.sort((a,b)=>score(b)-score(a));fields.name=candidates[0]?.v||'';
   if(new Set(candidates.map(p=>p.v)).size>1)fields.ocrNote='中文姓名多次辨識結果有差異，請核對原件';
   if(nameRect){const [x,y,w,h]=nameRect;const nearby=words.filter(v=>v.confidence>=65&&/^[\u3400-\u9fff]+$/.test(v.text)&&v.bbox.x0>=x&&v.bbox.x1<=x+w&&(v.bbox.y0+v.bbox.y1)/2>=y&&(v.bbox.y0+v.bbox.y1)/2<=y+h).sort((a,b)=>a.bbox.x0-b.bbox.x0).map(v=>v.text).join('');if(/^[\u3400-\u9fff]{2,4}$/.test(nearby)&&(!data.passportPage||nearby.length>=fields.name.length))fields.name=nearby;}
   if(surname){const b=surname.bbox,h=b.y1-b.y0;const sameRow=words.filter(v=>v.confidence>=65&&/^[\u3400-\u9fff]+$/.test(v.text)&&v.bbox.x0>=b.x0-(number?pw:width*.2)&&v.bbox.x1<=b.x0&&Math.abs((v.bbox.y0+v.bbox.y1-b.y0-b.y1)/2)<h).sort((a,b)=>a.bbox.x0-b.bbox.x0).map(v=>v.text).join('');if(/^[\u3400-\u9fff]{2,4}$/.test(sameRow)&&sameRow.length>=fields.name.length)fields.name=sameRow;}
  }finally{c.width=c.height=padded.width=padded.height=0;await chinese.terminate();}
 }finally{await eng.terminate();}
 Object.assign(fields,rawMrz);if(number)fields.passportNo=number.text;if(sourceName&&sourceName.length>=fields.name.length)fields.name=sourceName;if(data.sourceEnglish)fields.englishName=data.sourceEnglish;
 const english=(englishLine?.text||text).replace(/[—–-]+/g,'-').match(/\b([A-Z]{2,}),\s*([A-Z]+(?:\s*-\s*[A-Z]+)*)/m);if(!fields.englishName&&english&&!/EMERGENCY|NOTIFY/.test(english[0]))fields.englishName=english[1]+','+english[2].replace(/\s/g,'');
 if(!fields.id)fields.id=(text.match(/\b[A-Z][12]\d{8}\b/)||[''])[0];
 if(!fields.name){const m=text.match(/(?:姓名[^\n]*\n)\s*([\u3400-\u9fff]{2,4})/);if(m)fields.name=m[1];}
 if(!fields.birth)fields.birth=passportMonthDate(text.match(/(?:Date of birth|出生日期)[\s\S]{0,80}/i)?.[0]||'');
 if(fields.id)fields.gender=fields.id[1]==='1'?'男':'女';
 // Cross-check the visually similar 王/壬 against the corresponding romanized
 // given-name syllable. Always surface this correction for manual review.
 if(fields.name&&fields.englishName){const syllables=fields.englishName.split(',')[1]?.split('-')||[];if(syllables.length===fields.name.length-1){const chars=[...fields.name];for(let i=0;i<syllables.length;i++)if(chars[i+1]==='王'&&/^(JEN|REN)$/.test(syllables[i])){chars[i+1]='壬';fields.ocrNote='姓名含王／壬易混淆字，依英文拼音比對為壬，請核對原件';}fields.name=chars.join('');}}
 if(!fields.passportNo){const m=text.match(/(?:Passport No\.?|護照號碼)[\s\S]{0,80}?\b(\d{9})\b/i);if(m)fields.passportNo=m[1];}
 if(!fields.name&&!fields.id&&!fields.passportNo)return null;
 return passportBlock(fields);
}
