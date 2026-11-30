'use strict';
async function choosePassportCrop(file) {
 const bitmap=await createImageBitmap(file);let rotation=0,fine=0,mode='rectangle',selection=null,drag=null,points=[],pointDrag=-1,corrected=null,busy=false;
 const dialog=document.createElement('dialog');dialog.style.cssText='max-width:96vw;width:940px;max-height:94vh;overflow:auto;border:1px solid #aaa;border-radius:12px;padding:16px';
 const title=document.createElement('h3');title.textContent='框選／校正護照資料頁：'+file.name;
 const help=document.createElement('p');help.setAttribute('role','status');
 const modes=document.createElement('div');modes.className='btn-bar';
 const makeButton=(parent,label)=>{const b=document.createElement('button');b.type='button';b.className='btn-outline';b.textContent=label;parent.append(b);return b;};
 const rectangle=makeButton(modes,'矩形框選'),perspective=makeButton(modes,'四角拉正'),reset=makeButton(modes,'重新選取');
 const angleBox=document.createElement('div');angleBox.className='btn-bar';const rotate=makeButton(angleBox,'旋轉90度');
 const label=document.createElement('label');label.textContent='微調角度 ';const angle=document.createElement('input');angle.type='range';angle.min='-15';angle.max='15';angle.step='.5';angle.value='0';angle.setAttribute('aria-label','微調旋轉角度');const value=document.createElement('span');value.textContent='0°';label.append(angle,value);angleBox.append(label);
 const canvas=document.createElement('canvas');canvas.style.cssText='display:block;max-width:100%;touch-action:none;border:1px solid #bbb;cursor:crosshair;margin-top:10px';canvas.setAttribute('aria-label','框選資料頁或點選左上右上右下左下四角');
 const previewLabel=document.createElement('p');previewLabel.textContent='拉正預覽（確認文字及機讀碼沒有被切掉）';previewLabel.hidden=true;
 const previewCanvas=document.createElement('canvas');previewCanvas.style.cssText='max-width:100%;max-height:350px;object-fit:contain;border:1px solid #bbb';previewCanvas.hidden=true;
 const bar=document.createElement('div');bar.className='btn-bar';bar.style.cssText='position:sticky;bottom:0;background:#fff;padding:10px 0;border-top:1px solid #ddd;z-index:2';const preview=makeButton(bar,'預覽拉正'),use=makeButton(bar,'使用框選範圍'),whole=makeButton(bar,'整張辨識'),skip=makeButton(bar,'略過此檔');preview.hidden=true;
 dialog.append(title,modes,angleBox,help,canvas,previewLabel,previewCanvas,bar);document.body.append(dialog);
 const oriented=document.createElement('canvas');
 function discardPreview(){if(corrected){corrected.width=corrected.height=0;corrected=null;}previewCanvas.width=previewCanvas.height=0;previewLabel.hidden=previewCanvas.hidden=true;}
 function message(){help.textContent=mode==='rectangle'?'拖曳框選資料頁；需要上窄下寬校正時請選「四角拉正」。':'依序點選：①左上 → ②右上 → ③右下 → ④左下。請保留底部兩行機讀碼，點完可拖曳圓點微調。'+(points.length<4?' 下一點：'+['左上','右上','右下','左下'][points.length]:'');}
 function clear(){selection=null;points=[];pointDrag=-1;drag=null;discardPreview();message();draw();}
 function redrawImage(){const theta=(rotation+fine)*Math.PI/180,bw=Math.abs(bitmap.width*Math.cos(theta))+Math.abs(bitmap.height*Math.sin(theta)),bh=Math.abs(bitmap.height*Math.cos(theta))+Math.abs(bitmap.width*Math.sin(theta)),workScale=Math.min(1,3600/Math.max(bw,bh));oriented.width=Math.ceil(bw*workScale);oriented.height=Math.ceil(bh*workScale);const ctx=oriented.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,oriented.width,oriented.height);ctx.translate(oriented.width/2,oriented.height/2);ctx.scale(workScale,workScale);ctx.rotate(theta);ctx.drawImage(bitmap,-bitmap.width/2,-bitmap.height/2);const scale=Math.min(1,880/oriented.width,530/oriented.height);canvas.width=Math.ceil(oriented.width*scale);canvas.height=Math.ceil(oriented.height*scale);clear();}
 function draw(){const ctx=canvas.getContext('2d');ctx.drawImage(oriented,0,0,canvas.width,canvas.height);ctx.strokeStyle='#00cfff';ctx.lineWidth=3;
  if(mode==='rectangle'&&selection){const {x,y,w,h}=selection;ctx.fillStyle='rgba(0,75,151,.12)';ctx.fillRect(x,y,w,h);ctx.strokeRect(x,y,w,h);}
  if(mode==='perspective'&&points.length){ctx.beginPath();points.forEach((p,i)=>i?ctx.lineTo(p.x,p.y):ctx.moveTo(p.x,p.y));if(points.length===4)ctx.closePath();ctx.stroke();if(points.length===4){ctx.fillStyle='rgba(0,75,151,.12)';ctx.fill();}points.forEach((p,i)=>{ctx.beginPath();ctx.arc(p.x,p.y,10,0,Math.PI*2);ctx.fillStyle='#004B97';ctx.fill();ctx.fillStyle='#fff';ctx.font='bold 12px sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(String(i+1),p.x,p.y);});}
 }
 const point=e=>{const r=canvas.getBoundingClientRect();return {x:Math.max(0,Math.min(canvas.width-1,(e.clientX-r.left)*canvas.width/r.width)),y:Math.max(0,Math.min(canvas.height-1,(e.clientY-r.top)*canvas.height/r.height))};};
 canvas.onpointerdown=e=>{if(busy)return;discardPreview();const p=point(e);canvas.setPointerCapture(e.pointerId);if(mode==='rectangle')drag=p;else{pointDrag=points.findIndex(q=>Math.hypot(q.x-p.x,q.y-p.y)<18);if(pointDrag<0&&points.length<4){points.push(p);pointDrag=points.length-1;}message();draw();}};
 canvas.onpointermove=e=>{if(busy)return;const p=point(e);if(mode==='rectangle'&&drag){selection={x:Math.min(drag.x,p.x),y:Math.min(drag.y,p.y),w:Math.abs(p.x-drag.x),h:Math.abs(p.y-drag.y)};draw();}else if(mode==='perspective'&&pointDrag>=0){points[pointDrag]=p;discardPreview();draw();}};
 canvas.onpointerup=canvas.onpointercancel=()=>{drag=null;pointDrag=-1;};
 rectangle.onclick=()=>{if(busy)return;mode='rectangle';preview.hidden=true;use.textContent='使用框選範圍';clear();};perspective.onclick=()=>{if(busy)return;mode='perspective';preview.hidden=false;use.textContent='使用校正影像';clear();};reset.onclick=()=>{if(!busy)clear();};
 rotate.onclick=()=>{if(busy)return;rotation=(rotation+90)%360;redrawImage();};angle.oninput=()=>{if(busy)return;fine=Number(angle.value);value.textContent=fine+'°';redrawImage();};
 async function getCorrected(){if(corrected)return corrected;if(points.length!==4){help.textContent='請先依左上、右上、右下、左下點選四個角。';return null;}const mapped=points.map(p=>({x:p.x*oriented.width/canvas.width,y:p.y*oriented.height/canvas.height}));
  try{passportHomography(mapped);}catch(e){help.textContent=e.message;return null;}
  busy=true;const controls=[...dialog.querySelectorAll('button,input')];controls.forEach(el=>el.disabled=true);help.textContent='正在拉正圖片，請稍候…';
  try{await new Promise(r=>setTimeout(r,30));corrected=rectifyPassportCanvas(oriented,mapped);previewCanvas.width=corrected.width;previewCanvas.height=corrected.height;previewCanvas.getContext('2d').drawImage(corrected,0,0);previewCanvas.hidden=previewLabel.hidden=false;help.textContent='已產生拉正預覽。可拖曳四角重新調整，確認後按「使用校正影像」。';return corrected;}
  catch(e){help.textContent='無法校正：'+e.message;return null;}finally{busy=false;controls.forEach(el=>el.disabled=false);}
 }
 return await new Promise(resolve=>{
  const finish=result=>{dialog.close();dialog.remove();bitmap.close();oriented.width=oriented.height=0;discardPreview();resolve(result);};
  preview.onclick=getCorrected;
  use.onclick=async()=>{if(busy)return;let c;
   if(mode==='perspective'){c=await getCorrected();if(!c)return;}
   else{if(!selection||selection.w<20||selection.h<20){help.textContent='請先拖曳框選資料頁，或按「整張辨識」。';return;}const s=selection,sx=oriented.width/canvas.width,sy=oriented.height/canvas.height;c=document.createElement('canvas');c.width=Math.ceil(s.w*sx);c.height=Math.ceil(s.h*sy);c.getContext('2d').drawImage(oriented,s.x*sx,s.y*sy,s.w*sx,s.h*sy,0,0,c.width,c.height);}
   busy=true;use.disabled=true;const blob=await new Promise(r=>c.toBlob(r,'image/png'));if(mode==='rectangle')c.width=c.height=0;if(!blob){busy=false;use.disabled=false;help.textContent='無法產生校正圖片，請重新框選。';return;}finish(blob);
  };
  whole.onclick=()=>{if(busy)return;if(!rotation&&!fine){finish(file);return;}busy=true;oriented.toBlob(blob=>{if(blob)finish(blob);else{busy=false;help.textContent='無法產生旋轉圖片，請重試。';}},'image/png');};skip.onclick=()=>{if(!busy)finish(null);};dialog.oncancel=e=>{e.preventDefault();if(!busy)finish(null);};redrawImage();dialog.showModal();
 });
}
