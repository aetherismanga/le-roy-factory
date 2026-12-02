import {build} from 'esbuild';
import {resolve,dirname,join} from 'node:path';
import {fileURLToPath} from 'node:url';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
export async function buildNeobathCommerce(){
  await build({entryPoints:[join(root,'functions/neobath-anima/studio-adapter/commerce/server.mjs')],bundle:true,platform:'node',format:'cjs',target:'node22',outfile:join(root,'functions/neobath-anima/studio-dist/commerce-server.cjs'),logLevel:'warning'});
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url))await buildNeobathCommerce();
