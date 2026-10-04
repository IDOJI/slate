import {defineConfig} from 'vite';
export default defineConfig({
  base:'./',
  plugins:[{name:'slate-wkwebview-index',enforce:'post',transformIndexHtml(html){return html.replace('type="module" crossorigin','defer').replaceAll(' crossorigin','');}}],
  build:{emptyOutDir:false,rollupOptions:{output:{entryFileNames:'app.js',assetFileNames:asset=>asset.names.some(name=>name.endsWith('.css'))?'style.css':'[name][extname]',chunkFileNames:'chunk-[hash].js'}}},
});
