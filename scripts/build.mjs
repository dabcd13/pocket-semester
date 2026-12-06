import {build} from 'esbuild';
import {createHash} from 'node:crypto';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';

const root = new URL('../',import.meta.url);
const read = async name => (await readFile(new URL(name,root),'utf8')).replaceAll('\r\n','\n');
const bundled = await build({entryPoints:[fileURLToPath(new URL('web/app.js',root))],bundle:true,
  write:false,format:'iife',charset:'utf8',target:'es2020'});
const js = bundled.outputFiles[0].text.replaceAll('</script','<\\/script');
const font=(await readFile(new URL('assets/fonts/dm-sans.woff2',root))).toString('base64');
const css = '@font-face{font-family:"DM Sans";font-style:normal;font-weight:100 1000;src:url(data:font/woff2;base64,'+
  font+') format("woff2")}\n'+await read('web/style.css')+'\n/* '+await read('assets/fonts/dm-sans-LICENSE.txt')+' */';
const hash = s => "'sha256-"+createHash('sha256').update(s).digest('base64')+"'";
const policy = ["default-src 'none'",'script-src '+hash(js),'style-src '+hash(css),"font-src data:","img-src 'self' data:",
  "connect-src 'self'","form-action 'none'","base-uri 'none'","object-src 'none'"].join('; ');
const html = (await read('web/index.html'))
  .replace(/(<meta http-equiv="Content-Security-Policy" content=")[^"]+/,()=>'<meta http-equiv="Content-Security-Policy" content="'+policy)
  .replace('<link rel="stylesheet" href="./style.css">',()=>'<style>'+css+'</style>')
  .replace('<script type="module" src="./app.js"></script>','')
  .replace('</body>',()=>'<script>'+js+'</script></body>');
await mkdir(new URL('dist/',root),{recursive:true});
await writeFile(new URL('dist/index.html',root),html);
