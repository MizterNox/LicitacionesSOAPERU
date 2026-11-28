import {build} from 'vite';
import config from '../frontend/vite.config.js';
import {fileURLToPath} from 'node:url';
process.chdir(fileURLToPath(new URL('../frontend/',import.meta.url)));
// Load the existing config directly: no esbuild config bundling is needed.
await build({...config,configFile:false,root:fileURLToPath(new URL('../frontend/',import.meta.url)),define:{...config.define,'import.meta.env.VITE_API_URL':JSON.stringify('')}});
