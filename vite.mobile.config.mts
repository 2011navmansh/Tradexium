import react from '@vitejs/plugin-react';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { defineConfig, loadEnv, type Plugin } from 'vite';

const at = (path: string) => fileURLToPath(new URL(path, import.meta.url));

const { version } = JSON.parse(readFileSync(new URL('./mobile/package.json', import.meta.url), 'utf8')) as { version: string };

// Account sync runs the desktop's sync service, which imports Node modules; the phone gets the web
// build's stand-ins for them.
const nodeShims = ['crypto', 'events', 'fs', 'http', 'path', 'zlib']
  .map((name) => ({ find: `node:${name}`, replacement: at(`./src/web/node/${name}.ts`) }));

// In a phone's browser the page may reach only its own origin and the servers the build names.
// The native app gets no policy: its web view serves from capacitor:// and https://localhost.
function contentSecurity(servers: readonly string[]): Plugin {
  const connect = new Set<string>();
  for (const url of servers.filter(Boolean)) {
    const { origin, protocol, host } = new URL(url);
    connect.add(origin);
    connect.add(`${protocol === 'https:' ? 'wss' : 'ws'}://${host}`);
  }
  const policy = `default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self'; worker-src 'self'; connect-src 'self' ${[...connect].join(' ')}; manifest-src 'self'; base-uri 'self'; form-action 'self'; object-src 'none'`;
  return {
    name: 'tradexium-phone-web-csp',
    apply: 'build',
    transformIndexHtml: (html) => ({ html, tags: [{ tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: policy }, injectTo: 'head-prepend' }] }),
  };
}

// The feed's address comes from the build environment (repository secrets in release builds,
// a gitignored .env.local in development), so it never sits in the public source. `--mode web`
// builds the phone layout for phone browsers into the web app's /m/, from the web build's own address.
export default defineConfig(({ mode }) => {
  const env = { ...loadEnv(mode, process.cwd(), ['TRADEXIUM_', 'VITE_TRADEXIUM_']), ...process.env };
  const isWeb = mode === 'web';
  const feedUrl = env.TRADEXIUM_FEED_URL ?? env.VITE_TRADEXIUM_FEED_URL ?? '';
  const filesUrl = env.TRADEXIUM_FEED_FILES_URL ?? env.VITE_TRADEXIUM_FEED_FILES_URL ?? '';
  return {
    root: at('./mobile'),
    base: './',
    plugins: [react(), ...(isWeb ? [contentSecurity([feedUrl, filesUrl])] : [])],
    define: {
      __FEED_URL__: JSON.stringify(feedUrl),
      __FEED_FILES_URL__: JSON.stringify(filesUrl),
      __HAS_PUSH__: JSON.stringify(env.TRADEXIUM_PUSH === '1'),
      __APP_VERSION__: JSON.stringify(version),
      'process.pid': '0',
    },
    resolve: {
      alias: [
        { find: /^@meridian\/charts$/, replacement: at('./packages/meridian-charts/src/index.ts') },
        { find: /^@meridian\/charts\/(.*)$/, replacement: at('./packages/meridian-charts/src/') + '$1' },
        // The MT5 web transport opens sockets through the `ws` package; a phone page has only the
        // browser's WebSocket, which this stand-in presents in the same shape.
        { find: /^ws$/, replacement: at('./src/web/ws.ts') },
        ...nodeShims,
      ],
    },
    server: { port: 5201, strictPort: true, host: true },
    preview: { port: 5202, strictPort: true, host: true },
    // The Pine runtime worker loads PineTS with a dynamic import, which classic workers cannot do.
    worker: { format: 'es' },
    build: { outDir: at(isWeb ? './dist-web/m' : './dist-mobile'), emptyOutDir: true, chunkSizeWarningLimit: 1600 },
  };
});
