// Run in a browser. Layout, fonts, and random seeds are split before training.
export function drawTrainingImage(split, index, target) {
  let state = {train:501,validation:12015,test:49007}[split] + 13339*index;
  function random() {
    state = (Math.imul(state,1664525)+1013904223) >>> 0;
    return state / 4294967296;
  }
  const size = 210 + Math.floor(random()*225);
  const canvas = document.createElement('canvas');
  canvas.width = size; canvas.height = Math.round(size*(.57 + .27*random()));
  const ctx = canvas.getContext('2d');
  const w = canvas.width, h = canvas.height;
  const dark = index%7===0;
  const contrast = index%6===0 ? 183 : 7 + Math.floor(random()*96);
  const background = dark ? 44 : 223;
  const text = background + (dark ? contrast : -contrast);
  const gray = n => 'rgb('+n+','+n+','+n+')';
  ctx.fillStyle = gray(background);
  ctx.fillRect(0,0,w,h);
  const x = Math.floor(w*(.07+.08*random()));
  const y = Math.floor(h*(split==='train' ? .60 : split==='validation' ? .67 : .49));
  ctx.fillStyle = gray(dark ? 27 : 198);
  if(split==='train') ctx.fillRect(0,0,w,Math.max(20,h*.17));
  if(split==='validation') ctx.fillRect(0,0,12,h);
  if(split==='test') ctx.fillRect(0,h*.77,w,h*.23);

  ctx.font = 'bold '+Math.round(w/25)+'px Arial';
  ctx.fillStyle = gray(dark ? 149 : 78);
  ctx.fillText(split==='train'?'Family messages':split==='test'?'Forwarded photo':'Private conversation',x,h*.30);
  ctx.font = Math.round(w/34)+'px Arial';
  ctx.fillText(split==='test'?'Sent from another chat':'Can you check this?',x,h*.40);
  const font = split==='train' ? ['Arial','Georgia','Verdana'][index%3]
    : split==='validation' ? ['Arial','Georgia','Courier New'][index%3]
    : ['Verdana','Trebuchet MS','Times New Roman'][index%3];
  const px = (index%6===0 ? 16 : 6 + Math.floor(random()*11));
  ctx.font = (index%3===0?'bold ':'')+px+'px "'+font+'"';
  ctx.fillStyle = gray(text);
  if (target !== null) ctx.fillText(target,x,y);
  if (index%9===1) ctx.fillText('shop-ambiguous.example',x,y+Math.max(18,px*1.8));

  if (index%4===0 && index%6!==0) {
    const pixels = ctx.getImageData(0,0,w,h);
    for(let i=0;i<pixels.data.length;i+=4) {
      const noise = (random()-.5)*13;
      for(let c=0;c<3;c++) pixels.data[i+c]+=noise;
    }
    ctx.putImageData(pixels,0,0);
  }
  return canvas;
}
