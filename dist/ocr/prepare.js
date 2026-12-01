// Full-frame transformations preserve the position of the source evidence.
const recoveryMethods = ['scale', 'contrast', 'threshold'];

function describeOcrImage(image) {
  const preview = document.createElement('canvas');
  const ratio = Math.min(1, 240 / Math.max(image.width, image.height));
  preview.width = Math.max(1, Math.round(image.width * ratio));
  preview.height = Math.max(1, Math.round(image.height * ratio));
  const ctx = preview.getContext('2d', {willReadFrequently:true});
  ctx.drawImage(image, 0, 0, preview.width, preview.height);
  const data = ctx.getImageData(0, 0, preview.width, preview.height).data;
  const histogram = new Uint32Array(256);
  const gray = new Uint8Array(data.length / 4);
  let total = 0;
  let edge = 0;
  let strong = 0;
  for (let i = 0; i < gray.length; i++) {
    const value = Math.round(.299 * data[i*4] + .587 * data[i*4+1] + .114 * data[i*4+2]);
    gray[i] = value;
    histogram[value]++;
    total += value;
    if (i % preview.width) {
      const change = Math.abs(value - gray[i-1]);
      edge += change;
      if (change >= 30) strong++;
    }
  }
  function percentile(q) {
    let sum = 0;
    for (let i = 0; i < histogram.length; i++) {
      sum += histogram[i];
      if (sum >= gray.length * q) return i;
    }
    return 255;
  }
  const low = percentile(.02);
  const high = percentile(.98);
  return {low, high, features:[
    Math.log2(image.width), Math.log2(image.height), total / (255 * gray.length),
    low / 255, high / 255, (high-low) / 255,
    (percentile(.90)-percentile(.10)) / 255,
    edge / gray.length, strong / gray.length
  ]};
}

function prepareOcrImage(image, method, description) {
  const canvas = document.createElement('canvas');
  const factor = Math.min(2, 2100 / Math.max(image.width, image.height));
  canvas.width = Math.max(1, Math.round(factor * image.width));
  canvas.height = Math.max(1, Math.round(factor * image.height));
  const ctx = canvas.getContext('2d', {willReadFrequently:method !== 'scale'});
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
  if (method === 'scale') return canvas;
  const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const {data} = pixels;
  const {low, high} = description;
  const range = Math.max(6, high-low);
  for (let i = 0; i < data.length; i+=4) {
    const gray = .299*data[i] + .587*data[i+1] + .114*data[i+2];
    const normalized = 255*(gray-low)/range;
    const value = method === 'threshold' ? (normalized >= 127 ? 255 : 0) : normalized;
    data[i] = data[i+1] = data[i+2] = value;
  }
  ctx.putImageData(pixels, 0, 0);
  return canvas;
}

function ocrTerms({features}, model) {
  const standardized = features.map((value, i) => {
    const z = (value - model.center[i]) / model.spread[i];
    return Math.max(-5, Math.min(5, z));
  });
  const crossTerms = (model.interactions || []).map(([a,b]) => standardized[a] * standardized[b]);
  return [1, ...standardized, ...crossTerms];
}

function chooseOcrViews(description, model) {
  const terms = ocrTerms(description, model);
  const likelihood = weights => {
    const linear = weights.reduce((sum, weight, i) => sum + weight * terms[i], 0);
    return 1 / (1 + Math.exp(-linear));
  };
  const scores = model.heads.map((weights, index) => {
    const risk = model.riskHeads ? likelihood(model.riskHeads[index]) : 0;
    return likelihood(weights) - (model.penalty || 0)*risk;
  });
  const highest = Math.max(...scores);
  return highest >= model.cutoff ? model.pairs[scores.indexOf(highest)] : null;
}
