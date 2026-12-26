import {build} from 'esbuild'
await build({entryPoints:['src/modules/project-delivery/index.ts'],bundle:true,
  format:'esm',platform:'node',target:'node24',outfile:'build-server/archive.mjs'})
