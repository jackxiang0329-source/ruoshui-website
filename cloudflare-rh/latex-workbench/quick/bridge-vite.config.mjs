import {fileURLToPath} from 'node:url';
export default {build:{rollupOptions:{input:fileURLToPath(new URL('./bridge.html',import.meta.url))}}};
