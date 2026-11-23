import {defineConfig} from 'vite';
function bundledPdfCodecFallbacks(){
  return {name:'slate-local-pdf-codec-fallbacks',transform(code:string,id:string){
    if(!id.split('?')[0].endsWith('/pdfjs-dist/build/pdf.worker.mjs'))return;
    // PDF.js 6.4.299 uses relaxed-SIMD WASM, unavailable in current WKWebView.
    // Bundle its official JS decoders instead of dynamically loading a CDN/file module.
    const dynamicImport=/await import\(\s*\/\*webpackIgnore: true\*\/\s*\/\*@vite-ignore\*\/\s*`\$\{WasmImage\.#wasmUrl\}\$\{this\._noWasmFilename\}`\)/g;
    if([...code.matchAll(dynamicImport)].length!==1)throw new Error('PDF.js codec fallback hook changed; review before upgrading');
    const imports="import SlateOpenJPEG from 'pdfjs-dist/wasm/openjpeg_nowasm_fallback.js';\nimport SlateJBig2 from 'pdfjs-dist/wasm/jbig2_nowasm_fallback.js';\n";
    return {code:imports+code.replace(dynamicImport,"({'openjpeg_nowasm_fallback.js':{default:SlateOpenJPEG},'jbig2_nowasm_fallback.js':{default:SlateJBig2}}[this._noWasmFilename])"),map:null};
  }};
}
export default defineConfig({
  base:'./',
  worker:{plugins:()=>[bundledPdfCodecFallbacks()]},
  plugins:[
    // Hosts intentionally load one classic script (WKWebView file URLs cannot use the module loader).
    {name:'slate-classic-script-origin',enforce:'post',generateBundle:{order:'post',handler(_options,bundle){for(const chunk of Object.values(bundle))if(chunk.type==='chunk')chunk.code=chunk.code.replaceAll('import.meta.url','globalThis.location.href');}}},
    {name:'slate-wkwebview-index',enforce:'post',transformIndexHtml(html){return html.replace('type="module" crossorigin','defer').replaceAll(' crossorigin','');}},
  ],
  build:{emptyOutDir:false,rollupOptions:{output:{entryFileNames:'app.js',assetFileNames:asset=>asset.names.some(name=>name.endsWith('.css'))?'style.css':'[name][extname]',chunkFileNames:'chunk-[hash].js'}}},
});
