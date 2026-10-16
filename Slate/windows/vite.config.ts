import {defineConfig} from 'vite';
export default defineConfig({
  base:'./',
  plugins:[
    // Hosts intentionally load one classic script (WKWebView file URLs cannot use the module loader).
    {name:'slate-classic-script-origin',enforce:'post',generateBundle:{order:'post',handler(_options,bundle){for(const chunk of Object.values(bundle))if(chunk.type==='chunk')chunk.code=chunk.code.replaceAll('import.meta.url','globalThis.location.href');}}},
    {name:'slate-wkwebview-index',enforce:'post',transformIndexHtml(html){return html.replace('type="module" crossorigin','defer').replaceAll(' crossorigin','');}},
  ],
  build:{emptyOutDir:false,rollupOptions:{output:{entryFileNames:'app.js',assetFileNames:asset=>asset.names.some(name=>name.endsWith('.css'))?'style.css':'[name][extname]',chunkFileNames:'chunk-[hash].js'}}},
});
