export async function drawOpenFixture(split, index, fonts, words) {
  let seed = ({train:145455, validation:823841, test:6627337}[split] + Math.imul(index+1, 1779033703)) >>> 0;
  function random() {
    seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5;
    return (seed >>> 0) / 4294967296;
  }
  const width = 225 + Math.floor(random()*205);
  const height = Math.floor(width*(.56+random()*.25));
  const canvas = document.createElement('canvas');
  canvas.width=width; canvas.height=height;
  const ctx = canvas.getContext('2d',{willReadFrequently:true});
  const group = index%8;
  const dark = group===2 || index%19===0;
  const background = dark ? 32 : 226;
  const zone = group===4 ? 28+random()*28 : 12+random()*120;
  const contrast = group===0 ? 176 : zone;
  const gray = n => 'rgb('+n+','+n+','+n+')';
  const x = Math.round(width*(.07+.09*random()));
  const y = Math.round(height*({train:.57,validation:.69,test:.49}[split]+.08*random()));
  ctx.fillStyle=gray(background);
  ctx.fillRect(0,0,width,height);
  ctx.fillStyle=gray(dark?60:194);
  if(split==='train')ctx.fillRect(0,0,width,height*.18);
  else if(split==='validation')ctx.fillRect(0,0,width*.05,height);
  else ctx.fillRect(0,height*.80,width,height*.20);
  const font=fonts[index%fonts.length];
  const sampleWord = list => list[Math.floor(list.length*random())];
  const list=words[index%words.length];
  const name=({train:'mirto', validation:'cedro', test:'tiglio'})[split]+index.toString(36);
  const host='farmacia-'+name+'.example';
  const category=index%10===0?'blank':index%10===1?'multiple':'single';
  ctx.font='600 '+Math.round(width/25)+'px '+font;
  ctx.fillStyle=gray(dark?166:70);
  ctx.fillText(index%2?'Messaggio inoltrato':'Forwarded image',x,height*.27);
  ctx.font=Math.round(width/39)+'px '+font;
  ctx.fillText([sampleWord(list),sampleWord(list),sampleWord(list)].join(' '),x,height*.35,width*.79);
  const pixels = group===0 ? Math.round(width/18) : Math.round(5+random()*13);
  ctx.font=(group%3===0?'600 ':'')+pixels+'px '+font;
  ctx.fillStyle=gray(background + (dark ? contrast : -contrast));
  if(category!=='blank') ctx.fillText(host,x,y,width-x-10);
  if(category==='multiple') ctx.fillText('farmacia-altra.example',x,y+pixels+12,width-x-10);

  if (group===3 || group===5) {
    const after=document.createElement('canvas');
    after.width=width;after.height=height;
    const copy=after.getContext('2d');
    copy.filter='blur('+(group===3?.5+random()*.7:.2+random()*.4)+'px)';
    copy.drawImage(canvas,0,0);
    ctx.fillStyle=gray(background);ctx.fillRect(0,0,width,height);ctx.drawImage(after,0,0);
  }
  if (group===4 || group===6) {
    const data=ctx.getImageData(0,0,width,height);
    for(let i=0;i<data.data.length;i+=4) {
      const offset=(random()-.5)*(group===4?14:20)+(group===6?(i/4%width)*.07:0);
      data.data[i]+=offset;data.data[i+1]+=offset;data.data[i+2]+=offset;
    }
    ctx.putImageData(data,0,0);
  }
  if (group===7) {
    const jpg=new Image();
    jpg.src=canvas.toDataURL('image/jpeg',.17+random()*.33);
    await jpg.decode();
    ctx.drawImage(jpg,0,0);
  }
  return {canvas,category,expected:category==='single'?host:null};
}
