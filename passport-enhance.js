'use strict';
function passportResultFields(text) {const block=text?.match(/\[護照資料開始\]([\s\S]*?)\[護照資料結束\]/);return block?parsePassportFields(block[1]):null;}
function passportResultScore(text) {const p=passportResultFields(text);if(!p)return 0;return (p.name?1:0)+(p.englishName?1:0)+(parseBirthday(p.birth)?2:0)+(validateTwId(p.id)?4:0)+(/^\d{9}$/.test(p.passportNo)?2:0);}
async function enhancePassportRecognition(source,originalText,initial,base,status,layout={}) {
 if(passportResultScore(initial)>=10)return initial;
 if(!/T[MWU][NM]|CHIN[AEM]|護照|PASSPORT|P.?\s*<.*[A-Z]|<{3}/i.test(originalText))return initial;
 let image=source;if(typeof source==='string'){image=new Image();image.src=source;await image.decode();}
 const w=image.naturalWidth||image.width,h=image.naturalHeight||image.height;
 const slopes=(layout.blocks||[]).flatMap(b=>(b.paragraphs||[]).flatMap(p=>p.lines||[])).filter(l=>l.baseline&&l.baseline.x1-l.baseline.x0>w*.25&&l.text.replace(/\s/g,'').length>10).map(l=>Math.atan2(l.baseline.y1-l.baseline.y0,l.baseline.x1-l.baseline.x0)).filter(a=>Math.abs(a)<.25).sort((a,b)=>a-b);
 const angle=slopes.length?-slopes[Math.floor(slopes.length/2)]:0,bw=Math.abs(w*Math.cos(angle))+Math.abs(h*Math.sin(angle)),bh=Math.abs(h*Math.cos(angle))+Math.abs(w*Math.sin(angle)),scale=Math.min(3,2600/Math.max(bw,bh));
 const canvas=document.createElement('canvas');canvas.width=Math.ceil(bw*scale);canvas.height=Math.ceil(bh*scale);const ctx=canvas.getContext('2d',{willReadFrequently:true});ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.save();ctx.translate(canvas.width/2,canvas.height/2);ctx.scale(scale,scale);ctx.rotate(angle);ctx.drawImage(image,-w/2,-h/2);ctx.restore();
 const pixels=ctx.getImageData(0,0,canvas.width,canvas.height),cw=canvas.width,ch=canvas.height,grey=new Uint8Array(cw*ch),integral=new Float64Array((cw+1)*(ch+1));
 for(let y=0;y<ch;y++){let sum=0;for(let x=0;x<cw;x++){const i=y*cw+x,j=i*4;grey[i]=Math.round(pixels.data[j]*.299+pixels.data[j+1]*.587+pixels.data[j+2]*.114);sum+=grey[i];integral[(y+1)*(cw+1)+x+1]=integral[y*(cw+1)+x+1]+sum;}}
 const radius=Math.round(22*scale);
 for(let y=0;y<ch;y++)for(let x=0;x<cw;x++){const x0=Math.max(0,x-radius),x1=Math.min(cw,x+radius+1),y0=Math.max(0,y-radius),y1=Math.min(ch,y+radius+1);const mean=(integral[y1*(cw+1)+x1]-integral[y0*(cw+1)+x1]-integral[y1*(cw+1)+x0]+integral[y0*(cw+1)+x0])/((x1-x0)*(y1-y0));const i=y*cw+x,j=i*4,v=Math.max(0,Math.min(255,220+(grey[i]-mean)*2.5));pixels.data[j]=pixels.data[j+1]=pixels.data[j+2]=v;}
 ctx.putImageData(pixels,0,0);
 let best=initial;
 const worker=await Tesseract.createWorker('chi_tra_best+eng_best',1,{workerPath:base+'worker.min.js',corePath:base,langPath:base,workerBlobURL:false});
 try{for(const mode of ['11','3']){status.textContent='護照加強辨識：放大、修正明暗並重新定位中…';await worker.setParameters({tessedit_pageseg_mode:mode});const r=await worker.recognize(canvas,{}, {blocks:true});const candidate=await recognizeTaiwanPassport(canvas,r.data.text,worker,base,status,{...r.data,isPassportCandidate:true});if(passportResultScore(candidate)>passportResultScore(best))best=candidate;if(passportResultScore(best)>=10)break;}}
 finally{await worker.terminate();canvas.width=canvas.height=0;}
 const p=passportResultFields(best);
 if(p){const printed=originalText.replace(/[—–-]+/g,'-').match(/\b([A-Z]{2,}),\s*([A-Z]+(?:\s*-\s*[A-Z]+)+)/);if(!p.englishName&&printed&&!/EMERGENCY|NOTIFY/.test(printed[0]))p.englishName=printed[1]+','+printed[2].replace(/\s/g,'');
  const current=isoBirthday(p.birth),dates=(originalText.match(/\d{1,2}\s*(?:JAN|FEB|MAR|APR|MAY|JUN|JUL|AUG|SEP|OCT|NOV|DEC)\s*\d{4}/gi)||[]).map(passportMonthDate).filter(Boolean),conflict=dates.find(d=>current&&d!==current&&d.slice(5)===current.slice(5));
  if(conflict){p.birth=conflict;p.ocrNote='生日年份重讀結果不一致，已保留原始文字日期，請核對原件'+(p.ocrNote?'；'+p.ocrNote:'');}
  if(passportResultScore(best)<4){p.name='';p.englishName='';p.passportNo='';}
  p.ocrNote='已使用加強辨識，姓名及證號仍須核對原件'+(passportResultScore(best)<10?'；欄位未完整，請框選資料頁重試或手動補上':'')+(p.ocrNote?'；'+p.ocrNote:'');
  return passportBlock({...p,birth:isoBirthday(p.birth)});
 }
 return best;
}
