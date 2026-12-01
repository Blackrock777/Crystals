// Decode on a working copy. The original stays intact for the visual comparison.
function paintTrainingQr(context, left, top, cell) {
  const quiet = 4;
  context.fillStyle = '#fff';
  context.fillRect(left, top, (trainingQrRows.length + quiet*2)*cell, (trainingQrRows.length + quiet*2)*cell);
  context.fillStyle = '#11241e';
  trainingQrRows.forEach((row,y) => {
    for (let x=0; x<row.length; x++) {
      if (row[x] === '1') context.fillRect(left+(x+quiet)*cell, top+(y+quiet)*cell, cell, cell);
    }
  });
}

function readQrEvidence(image) {
  const work = document.createElement('canvas');
  work.width=image.width; work.height=image.height;
  const context = work.getContext('2d', {willReadFrequently:true});
  context.drawImage(image,0,0);
  const w=work.width, h=work.height;
  // Multiple finder patterns can confuse a full-frame single-symbol scan.
  // Try overlapping strips as well, with coordinates translated to the image.
  const wide=Math.ceil(w*0.62), tall=Math.ceil(h*0.62);
  const regions=[[0,0,w,h],[0,0,wide,h],[w-wide,0,wide,h],[0,0,w,tall],[0,h-tall,w,tall]];
  function decode() {
    for(const [x,y,width,height] of regions) {
      const pixels=context.getImageData(x,y,width,height);
      const hit=jsQR(pixels.data,width,height);
      if(!hit)continue;
      const corners=['topLeftCorner','topRightCorner','bottomRightCorner','bottomLeftCorner'].map(key=>({
        x:x+hit.location[key].x, y:y+hit.location[key].y
      }));
      return {data:hit.data,corners};
    }
    return null;
  }
  const hit=decode();
  if(!hit) return {state:'none',textImage:image};
  const {corners}=hit;
  context.beginPath();
  corners.forEach(({x,y},i)=>i ? context.lineTo(x,y) : context.moveTo(x,y));
  context.closePath();
  context.fillStyle='#fff';context.strokeStyle='#fff';context.lineWidth=4;context.fill();context.stroke();
  if(decode()) return {state:'multiple', textImage:work};
  // Only a plain fictional HTTPS origin is needed in this exercise. Leave
  // arbitrary payloads untouched and never turn decoded text into a link.
  const match=/^https:\/\/((?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+example)\/?$/i.exec(hit.data);
  if(!match) return {state:'unsupported',textImage:work};
  return {state:'read',host:match[1].toLowerCase(),textImage:work};
}
