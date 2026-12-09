import {attachmentBytes} from './pdfAttachmentModel';
// Inline the supporting fonts/CMaps/codecs so packaged Windows and Mac apps need no CDN or asset server.
const assets=import.meta.glob<string>([
 '/node_modules/pdfjs-dist/cmaps/*.bcmap',
 '/node_modules/pdfjs-dist/standard_fonts/*.{pfb,ttf}',
 '/node_modules/pdfjs-dist/wasm/{jbig2,openjpeg}.wasm',
],{query:'?url&inline',import:'default',eager:true});
const byName=new Map(Object.entries(assets).map(([path,value])=>[path.slice(path.lastIndexOf('/')+1),value]));
export class LocalPdfAssets{
 async fetch({filename,kind}:{filename:string;kind:string}){
  if(!['cMapUrl','standardFontDataUrl','wasmUrl'].includes(kind)||filename.includes('/')||filename.includes('\\'))throw new Error('Unknown PDF asset');
  const asset=byName.get(filename);if(!asset)throw new Error('Missing bundled PDF asset');return attachmentBytes(asset);
 }
}
