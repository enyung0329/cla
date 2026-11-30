'use strict';
function validPassportQuad(points) {
 if(points.length!==4||points.some(p=>!Number.isFinite(p.x)||!Number.isFinite(p.y)))return false;
 const crosses=points.map((p,i)=>{const q=points[(i+1)%4],r=points[(i+2)%4];return (q.x-p.x)*(r.y-q.y)-(q.y-p.y)*(r.x-q.x);});
 const area=Math.abs(points.reduce((s,p,i)=>s+p.x*points[(i+1)%4].y-p.y*points[(i+1)%4].x,0))/2;
 return area>400&&(crosses.every(v=>v>1)||crosses.every(v=>v< -1));
}
function passportHomography(points) {
 if(!validPassportQuad(points))throw new Error('請依左上、右上、右下、左下點選四角，四角不可交叉或重疊。');
 const unit=[[0,0],[1,0],[1,1],[0,1]],matrix=[];
 for(let i=0;i<4;i++){const [u,v]=unit[i],{x,y}=points[i];matrix.push([u,v,1,0,0,0,-u*x,-v*x,x],[0,0,0,u,v,1,-u*y,-v*y,y]);}
 for(let col=0;col<8;col++){let pivot=col;for(let r=col+1;r<8;r++)if(Math.abs(matrix[r][col])>Math.abs(matrix[pivot][col]))pivot=r;
  if(Math.abs(matrix[pivot][col])<1e-10)throw new Error('四角距離太近，請重新點選。');[matrix[col],matrix[pivot]]=[matrix[pivot],matrix[col]];
  const factor=matrix[col][col];for(let j=col;j<9;j++)matrix[col][j]/=factor;
  for(let r=0;r<8;r++){if(r===col)continue;const f=matrix[r][col];for(let j=col;j<9;j++)matrix[r][j]-=f*matrix[col][j];}
 }
 return matrix.map(r=>r[8]);
}
function rectifyPassportCanvas(source,points) {
 const m=passportHomography(points),distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
 let width=Math.max(distance(points[0],points[1]),distance(points[3],points[2])),height=Math.max(distance(points[0],points[3]),distance(points[1],points[2]));
 const scale=Math.min(1,2600/Math.max(width,height),Math.sqrt(6000000/(width*height)));width=Math.max(2,Math.round(width*scale));height=Math.max(2,Math.round(height*scale));
 const src=source.getContext('2d',{willReadFrequently:true}).getImageData(0,0,source.width,source.height),out=document.createElement('canvas');out.width=width;out.height=height;
 const ctx=out.getContext('2d'),dst=ctx.createImageData(width,height),sw=source.width,sh=source.height;
 for(let y=0;y<height;y++){const v=y/(height-1);for(let x=0;x<width;x++){const u=x/(width-1),den=m[6]*u+m[7]*v+1;
  const px=Math.max(0,Math.min(sw-1,(m[0]*u+m[1]*v+m[2])/den)),py=Math.max(0,Math.min(sh-1,(m[3]*u+m[4]*v+m[5])/den));
  const x0=Math.floor(px),y0=Math.floor(py),x1=Math.min(sw-1,x0+1),y1=Math.min(sh-1,y0+1),fx=px-x0,fy=py-y0,i=(y*width+x)*4;
  const a=(y0*sw+x0)*4,b=(y0*sw+x1)*4,c=(y1*sw+x0)*4,d=(y1*sw+x1)*4;
  for(let k=0;k<3;k++)dst.data[i+k]=Math.round(src.data[a+k]*(1-fx)*(1-fy)+src.data[b+k]*fx*(1-fy)+src.data[c+k]*(1-fx)*fy+src.data[d+k]*fx*fy);dst.data[i+3]=255;
 }}
 ctx.putImageData(dst,0,0);return out;
}
