// Public source versions are pinned for repeatable, offline training after download.
import { mkdir, readFile, writeFile } from 'node:fs/promises';
const assets = new URL('./open-data/', import.meta.url);
const googleFonts = '06bfe0d62a98375cb09c942fa18e68bd32cff057';
const tesseractData = '07930fd9f246622c26eb5de794d9212ceac432d3';
export const families = {
  train: [
    ['Atkinson','atkinsonhyperlegiblenext','AtkinsonHyperlegibleNext[wght].ttf'],
    ['Barlow','barlow','Barlow-Regular.ttf'],
    ['Plex','ibmplexmono','IBMPlexMono-Regular.ttf']
  ],
  validation: [['Source','sourcesans3','SourceSans3[wght].ttf']],
  test: [['Lexend','lexend','Lexend[wght].ttf'], ['Inter','inter','Inter[opsz,wght].ttf']]
};
async function cache(name, url) {
  const file=new URL(name,assets);
  try { return await readFile(file); }
  catch(error) { if(error.code!=='ENOENT') throw error; }
  const result=await fetch(url);
  if(!result.ok) throw new Error('Could not download '+url+' ('+result.status+')');
  const buffer=Buffer.from(await result.arrayBuffer());
  await writeFile(file,buffer);
  return buffer;
}
export async function loadOpenData() {
  await mkdir(assets,{recursive:true});
  const base='https://raw.githubusercontent.com/';
  const upstream=base+'tesseract-ocr/langdata_lstm/'+tesseractData+'/';
  await cache('tesseract-LICENSE.txt',upstream+'LICENSE');
  const words=await Promise.all(['ita','eng'].map(async code=>{
    const file=await cache(code+'.txt',upstream+code+'/'+code+'.wordlist');
    return file.toString('utf8').split(/\s+/u)
      .map(word=>word.toLowerCase()).filter(word=>/^[a-zàèéìòù]{3,12}$/.test(word));
  }));
  const bySplit=Object.fromEntries(await Promise.all(Object.entries(families).map(async ([split, fonts])=>{
    const loaded=await Promise.all(fonts.map(async ([name,path,file])=>{
      const root=base+'google/fonts/'+googleFonts+'/ofl/'+path+'/';
      const data=await cache(name+'.ttf',root+encodeURIComponent(file));
      await cache(name+'-OFL.txt',root+'OFL.txt');
      return [name,data.toString('base64')];
    }));
    return [split,loaded];
  })));
  // Use independent word slices for each split. Public words are distractors
  // only. All labelled hostnames come from the fixture generator.
  const partitions=Object.keys(families);
  return Object.fromEntries(partitions.map((split,index)=>[
    split,{fonts:bySplit[split],words:words.map(list=>{
      const start=Math.floor(index*list.length/partitions.length);
      const end=Math.floor((index+1)*list.length/partitions.length);
      const step=Math.ceil((end-start)/768);
      return list.slice(start,end).filter((_,i)=>i%step===0);
    })}
  ]));
}
