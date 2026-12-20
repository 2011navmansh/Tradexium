import { ipcRenderer } from 'electron';

ipcRenderer.on('relay:socket', (event, url: string) => {
  window.postMessage({ type: 'tradexium-socket', url }, '*', event.ports);
});
