import {defineConfig} from 'vite';
export default defineConfig({base:'./',build:{emptyOutDir:false,rollupOptions:{output:{entryFileNames:'app.js',assetFileNames:asset=>asset.names.some(name=>name.endsWith('.css'))?'style.css':'[name][extname]',chunkFileNames:'chunk-[hash].js'}}}});
