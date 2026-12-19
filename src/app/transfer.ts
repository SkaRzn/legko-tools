const endpoint='/api/compress';
const part=2*1024*1024;
async function check(response:Response){
 if(response.ok)return;
 const info=await response.json().catch(()=>null);
 throw new Error(info?.error || (response.status===413?'Сервер отклонил размер загрузки.':response.status===504?'Сервер не ответил вовремя. Повторите попытку.':`Ошибка передачи файла (HTTP ${response.status}).`));
}
export async function transfer(file:File,ext:string,level:number,flat:boolean,signal:AbortSignal,progress:(s:string)=>void){
 let id='';
 try{
  const query=new URLSearchParams({ext,level:String(level),size:String(file.size),flat:flat?'1':'0'});
  for(let i=0;i<file.size;i+=part){
   progress(`Загрузка ${Math.floor(100*i/file.size)}%`);
   const res=await fetch(id?endpoint:`${endpoint}?${query}`,{method:id?'PUT':'POST',signal,body:file.slice(i,i+part),headers:{'X-Job':id,'X-Offset':String(i),'Content-Type':'application/octet-stream'}});
   await check(res);const state=await res.json();id=state.id;
   if(!id||state.received!==Math.min(i+part,file.size))throw Error('Загрузка прервалась. Повторите попытку.');
  }
  const started=Date.now();progress('Сжатие…');
  const parts:ArrayBuffer[]=[];let offset=0;
  for(;;){
   const response=await fetch(endpoint,{cache:'no-store',signal,headers:{'X-Job':id,'X-Offset':String(offset)}});
   await check(response);
   if(response.status===202){
    await new Promise(resolve=>setTimeout(resolve,Date.now()-started<3000?450:1500));
    progress(`Сжатие · ${Math.floor((Date.now()-started)/1000)} с`);continue;
   }
   if(response.status===204)return null;
   const size=Number(response.headers.get('X-Size'));
   const bytes=await response.arrayBuffer();
   if(!size||!bytes.byteLength||bytes.byteLength+offset>size)throw Error('Получен неполный файл. Повторите попытку.');
   parts.push(bytes);offset+=bytes.byteLength;
   if(offset===size)return new Blob(parts,{type:'application/octet-stream'});
   progress(`Получение ${Math.floor(100*offset/size)}%`);
  }
 }finally{
  if(id)void fetch(endpoint,{method:'DELETE',headers:{'X-Job':id},keepalive:true}).catch(()=>{});
 }
}
