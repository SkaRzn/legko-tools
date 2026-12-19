import {after} from 'next/server';
import {category,limit} from '@/formats';
import sharp from 'sharp';
import {mkdtemp,readFile,rm,stat,appendFile,unlink,open} from 'node:fs/promises';
import {execFile} from 'node:child_process';
import {randomUUID} from 'node:crypto';
import {promisify} from 'node:util';
import {tmpdir} from 'node:os';
import path from 'node:path';

export const maxDuration=900;
const run=promisify(execFile);
const ffmpeg=path.join(process.cwd(),'node_modules','ffmpeg-static',process.platform==='win32'?'ffmpeg.exe':'ffmpeg');
const demux:Record<string,string>={mp4:'mov',mov:'mov',webm:'matroska',mkv:'matroska',avi:'avi',mp3:'mp3',wav:'wav',m4a:'mov',flac:'flac',ogg:'ogg'};
const chunk=2*1024*1024;
interface Job {
 id:string;dir:string;ext:string;level:number;flatten:boolean;size:number;received:number;
 state:'upload'|'writing'|'processing'|'ready'|'error';controller:AbortController;
 result:number;error:string;timer?:NodeJS.Timeout;
}
const store=globalThis as typeof globalThis & {lightJobs?:Map<string,Job>};
const jobs=store.lightJobs??=new Map<string,Job>();
const fail=(error:string,status=422)=>Response.json({error},{status});
const missing=()=>fail('Время хранения истекло. Загрузите файл ещё раз.',410);
async function dispose(j:Job){
 clearTimeout(j.timer);jobs.delete(j.id);j.controller.abort();
 await rm(j.dir,{recursive:true,force:true,maxRetries:2});
}
function expire(j:Job){clearTimeout(j.timer);j.timer=setTimeout(()=>void dispose(j),5*60*1000);j.timer.unref()}

async function media(j:Job,video:boolean){
 const {level,dir,ext}=j;
 const opts={cwd:dir,timeout:820000,signal:j.controller.signal,killSignal:'SIGKILL' as const,maxBuffer:1024*1024};
 const input=['-hide_banner','-nostdin','-protocol_whitelist','file','-f',demux[ext],'-threads','2','-i','input'];
 const probe=await run(ffmpeg,input,{...opts,timeout:15000}).catch((e:{stderr?:string})=>({stderr:e.stderr??''}));
 const match=probe.stderr.match(/Duration: (\d+):(\d+):([\d.]+)/);
 const seconds=match?+match[1]*3600 + +match[2]*60 + +match[3]:0;
 const rate=seconds?j.size*8/seconds/1000:0;
 const audio=video&&/Audio:/.test(probe.stderr)?[128,80,48][level]:0;
 const side=[1920,1280,854][level];
 const cap=rate?Math.max(60,Math.round(rate*[.78,.54,.32][level]-audio)):[4500,1800,700][level];
 const filter=`scale=w='min(iw,${side})':h='min(ih,${side})':force_original_aspect_ratio=decrease:force_divisible_by=2:flags=bicubic,format=yuv420p`;
 const encode=video?['-map','0:V:0','-map','0:a:0?','-vf',filter,'-fpsmax',level===0?'60':'30','-c:v','libx264','-threads','3','-preset','veryfast','-crf',['24','29','34'][level],'-maxrate',`${cap}k`,'-bufsize',`${cap}k`,'-c:a','aac','-movflags','+faststart']:['-map','0:a:0','-vn','-c:a','libmp3lame'];
 await run(ffmpeg,['-loglevel','error','-filter_threads','2',...input,'-map_metadata','-1','-map_chapters','-1',...encode,'-ac','2','-ar','44100','-b:a',`${audio||[160,96,64][level]}k`,'-fs',String(limit*2),'-f',video?'mp4':'mp3','output'],opts);
}

async function processJob(j:Job){
 const {ext,level,dir}=j,type=category(ext);
 const input=path.join(dir,'input'),out=path.join(dir,'output');
 try{
  if(type===0){
   const quality=[85,66,42][level];const img=sharp(input,{limitInputPixels:60000000}).rotate();
   const meta=await img.metadata();
   if(!['jpeg','png','webp','heif'].includes(meta.format)||(meta.pages||1)>1)throw Error();
   await (ext==='png'?img.png({palette:true,quality,compressionLevel:9}):ext==='webp'?img.webp({quality}):ext==='avif'?img.avif({quality,effort:3}):img.jpeg({quality,mozjpeg:true})).toFile(out);
  }else if(type===1){
   await run(process.execPath,[path.join(process.cwd(),'scripts/pdf.mjs'),input,out,String(level),j.flatten?'yes':'no'],{timeout:480000,signal:j.controller.signal,killSignal:'SIGKILL'});
  }else await media(j,type===2);
  const size=(await stat(out)).size;
  if(!size)throw Error();
  j.result=size<j.size?size:0;j.state='ready';
 }catch(err){
  const e=err as {code?:number|string;killed?:boolean;stderr?:string};
  j.state='error';
  j.error=e.killed?'Обработка заняла слишком много времени. Попробуйте более короткий файл.':
   e.code==='ENOENT'||e.code==='EACCES'?'Серверный обработчик недоступен. Повторите позже.':
   type===1?(e.code===12?'PDF защищён паролем. Загрузите копию без защиты.':'Не удалось прочитать PDF. Проверьте, открываются ли все страницы.'):
   type===0?'Не удалось прочитать изображение. Поддерживаются статичные файлы до 60 Мп.':
   /moov atom not found|Invalid data found/.test(e.stderr||'')?'Файл повреждён или не соответствует расширению. Проверьте исходный файл.':
   /matches no streams/.test(e.stderr||'')?(type===2?'В файле нет видеодорожки.':'В файле нет аудиодорожки.'):
   type===2?'Не удалось перекодировать видеодорожку. Проверьте, воспроизводится ли файл до конца.':'Не удалось перекодировать аудиодорожку.';
 }finally{await unlink(input).catch(()=>{});if(jobs.has(j.id))expire(j)}
}

async function receive(req:Request,j:Job,offset:number){
 if(j.state!=='upload'||offset!==j.received)return fail('Неверная позиция загрузки. Повторите попытку.',409);
 j.state='writing';
 try{
  const reader=req.body?.getReader();if(!reader)return fail('Нет данных файла.',400);
  const parts:Buffer[]=[];let length=0;
  while(true){const {value,done}=await reader.read();if(done)break;
   length+=value.length;if(length>chunk||length+j.received>j.size){await reader.cancel();return fail('Превышен размер части файла.',413)}
   parts.push(Buffer.from(value));
  }
  if(!length)return fail('Пустая часть файла.',400);
  await appendFile(path.join(j.dir,'input'),Buffer.concat(parts));j.received+=length;
 }finally{j.state='upload';expire(j)}
 if(j.received===j.size){
  clearTimeout(j.timer);j.state='processing';after(()=>processJob(j));
 }
 return Response.json({id:j.id,received:j.received},{status:202});
}
export async function POST(req:Request){
 const p=new URL(req.url).searchParams,ext=p.get('ext')||'',level=Number(p.get('level')),size=Number(p.get('size'));
 if(!Number.isSafeInteger(size)||size<1||size>limit||category(ext)<0||![0,1,2].includes(level))return fail('Проверьте формат и размер файла (до 200 МБ).',400);
 if(jobs.size>=10||[...jobs.values()].filter(j=>j.state==='processing').length>=3)return fail('Сервер занят. Повторите позже.',429);
 const j:Job={id:randomUUID(),dir:await mkdtemp(path.join(tmpdir(),'legko-')),ext,level,size,flatten:p.get('flat')==='1',received:0,state:'upload',controller:new AbortController(),result:0,error:''};
 jobs.set(j.id,j);return receive(req,j,0);
}
function lookup(req:Request){return jobs.get(req.headers.get('x-job')||'')}
export async function PUT(req:Request){const j=lookup(req);if(!j)return missing();return receive(req,j,Number(req.headers.get('x-offset')))}
export async function DELETE(req:Request){const j=lookup(req);if(j)await dispose(j);return new Response(null,{status:204})}
export async function GET(req:Request){
 const j=lookup(req);if(!j)return missing();
 if(j.state==='error')return fail(j.error);
 if(j.state!=='ready')return Response.json({state:j.state},{status:202,headers:{'Cache-Control':'no-store'}});
 if(!j.result)return new Response(null,{status:204});
 expire(j);
 const start=Number(req.headers.get('x-offset')||0);
 if(!Number.isInteger(start)||start<0||start>=j.result)return fail('Ошибка получения файла.',416);
 const buf=new Uint8Array(Math.min(chunk,j.result-start));
 const f=await open(path.join(j.dir,'output'),'r');
 try{const {bytesRead}=await f.read(buf,0,buf.length,start);
 return new Response(buf.subarray(0,bytesRead),{headers:{'Content-Type':'application/octet-stream','Cache-Control':'no-store','X-Size':String(j.result)}});
 }finally{await f.close()}
}
