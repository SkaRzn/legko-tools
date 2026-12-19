import * as mupdf from 'mupdf';
import sharp from 'sharp';
import {readFile, writeFile} from 'node:fs/promises';
import {PDFDocument} from 'pdf-lib';

const [input, output, mode, flatten] = process.argv.slice(2);
const level = Number(mode);
const source = await readFile(input);
const doc = mupdf.Document.openDocument(source, 'application/pdf');
if (doc.needsPassword()) process.exit(12);
const pages = doc.countPages();
if (!pages) process.exit(13);
const name = key => doc.newName(key);
const maxPixels = 55000000;
const quality = [76, 48, 28][level];
const side = [2050, 1350, 980][level];
sharp.cache(false);

async function optimizeImage(obj) {
  if (!obj.isStream() || obj.get('Subtype').toString() !== '/Image') return;
  if (obj.get('ImageMask').toString() === 'true' || !obj.get('Mask').isNull() || !obj.get('SMaskInData').isNull()) return;
  const w = obj.get('Width').asNumber(), h = obj.get('Height').asNumber();
  const length = obj.get('Length').asNumber();
  if (length < 1500 || w*h > maxPixels || w*h < 4096 || obj.get('BitsPerComponent').asNumber() === 1) return;
  const image = doc.loadImage(obj);
  let pix, rgb;
  try {
    pix = image.toPixmap();
    rgb = pix.convertToColorSpace(mupdf.ColorSpace.DeviceRGB, false);
    const pixels = Buffer.from(rgb.getPixels());
    const photo = sharp(pixels, {raw:{width:rgb.getWidth(),height:rgb.getHeight(),channels:3}});
    // Soft masks must retain their original pixel alignment.
    if (obj.get('SMask').isNull()) photo.resize(side,side,{fit:'inside',withoutEnlargement:true});
    const gray = obj.get('ColorSpace').toString() === '/DeviceGray';
    if (gray) photo.toColourspace('b-w');
    const {data,info} = await photo.jpeg({quality,mozjpeg:true}).toBuffer({resolveWithObject:true});
    if (data.length >= length) return;
    obj.writeRawStream(data);
    obj.put('Width',info.width); obj.put('Height',info.height);
    obj.put('BitsPerComponent',8);
    obj.put('ColorSpace',name(info.channels===1?'DeviceGray':'DeviceRGB'));
    obj.put('Filter',name('DCTDecode'));
    for(const k of ['DecodeParms','Decode','Metadata','Alternates']) obj.delete(k);
  } finally {
    rgb?.destroy(); pix?.destroy(); image.destroy(); mupdf.emptyStore();
  }
}

const count = doc.countObjects();
for (let id=1;id<count;id++) {
  const obj = doc.newIndirect(id);
  try { await optimizeImage(obj); } catch { /* Keep unsupported image encodings intact. */ }
  finally { obj.destroy(); }
}
doc.getTrailer().get('Root').delete('Metadata');
const saved = doc.saveToBuffer('garbage=4,compress=yes,compress-images=yes,compress-fonts=yes,compression-effort=100,objstms=yes');
let best = Buffer.from(saved.asUint8Array());
saved.destroy(); doc.destroy(); mupdf.emptyStore();
if (flatten === 'yes') {
  const original = mupdf.Document.openDocument(source,'application/pdf');
  const flat = await PDFDocument.create();
  let total = 0;
  for (let i=0;i<pages;i++) {
    const page = original.loadPage(i);
    const [x,y,r,b] = page.getBounds(), width=r-x, height=b-y;
    const scale = Math.min([2,1.5,1.15][level],side/Math.max(width,height));
    const bitmap = page.toPixmap(mupdf.Matrix.scale(scale,scale),mupdf.ColorSpace.DeviceRGB,false,true);
    const jpg = Buffer.from(bitmap.asJPEG(quality));
    bitmap.destroy();page.destroy();mupdf.emptyStore();
    total += jpg.length;
    if(total >= Math.min(best.length,source.length)) break;
    flat.addPage([width,height]).drawImage(await flat.embedJpg(jpg),{x:0,y:0,width,height});
  }
  if(flat.getPageCount()===pages){
    const bytes=await flat.save();
    if(bytes.length<best.length) best=Buffer.from(bytes);
  }
}
const check=mupdf.Document.openDocument(best,'application/pdf');
if(check.countPages()!==pages) process.exit(13);
await writeFile(output,best);
