import { contextBridge, ipcRenderer, type IpcRendererEvent } from 'electron';
import type { TerminalEvent, TerminalMethod, ConnectionSettings, TerminalApi, WindowAction } from '../shared/protocol';
import type { AutomationApi, AutomationEvent, AutomationMethod } from '../shared/automation';
import type { JournalingApi, JournalingEvent, JournalingMethod } from '../shared/journaling';
import type { UpdateApi, UpdateEvent, UpdateMethod } from '../shared/updates';
import type { ZoomStep } from '../shared/zoom';
import type { AgentApi, AgentEvent, AgentMethod, AgentToolCall } from '../shared/agent';

class RequestError extends Error {
  constructor(readonly code: number, message: string) {
    super(message);
  }
}

// One IPC listener per channel fans out to every subscriber, instead of one IPC
// listener per subscription (which trips Node's max-listener warning).
function channel(name: string) {
  const listeners = new Map<string, Set<(data: never) => void>>();
  ipcRenderer.on(name, (_: IpcRendererEvent, event: string, data: unknown) => {
    for (const listener of listeners.get(event) ?? []) listener(data as never);
  });
  return (event: string, listener: (data: never) => void) => {
    const set = listeners.get(event) ?? new Set();
    set.add(listener);
    listeners.set(event, set);
    return () => { set.delete(listener); };
  };
}

async function invoke(name: string, method: string, params: unknown) {
  const reply = await ipcRenderer.invoke(name, method, params);
  if (reply.error) throw new RequestError(reply.error.code, reply.error.message);
  return reply.result;
}

const onTerminal = channel('terminal:event');
const onAutomation = channel('automation:event');
const onJournaling = channel('journaling:event');
const onUpdates = channel('updates:event');
const onAgent = channel('agent:event');

const api: TerminalApi = {
  request: (method: TerminalMethod, params: unknown) => invoke('terminal:request', method, params),
  on: (event: TerminalEvent, listener: (data: never) => void) => onTerminal(event, listener),
  link: () => ipcRenderer.invoke('terminal:link'),
  settings: () => ipcRenderer.invoke('settings:get'),
  saveSettings: (settings: ConnectionSettings) => ipcRenderer.invoke('settings:save', settings),
  zoom: (step: ZoomStep) => ipcRenderer.invoke('zoom:step', step),
  windowAction: (action: WindowAction) => ipcRenderer.invoke('window:action', action),
  notifyAlert: (title: string, body: string) => ipcRenderer.invoke('alerts:notify', { title, body }),
  platform: process.platform,
} as TerminalApi;

const automation: AutomationApi = {
  request: (method: AutomationMethod, params: unknown) => invoke('automation:request', method, params),
  on: (event: AutomationEvent, listener: (data: never) => void) => onAutomation(event, listener),
} as AutomationApi;

const journaling: JournalingApi = {
  request: (method: JournalingMethod, params: unknown) => invoke('journaling:request', method, params),
  on: (event: JournalingEvent, listener: (data: never) => void) => onJournaling(event, listener),
} as JournalingApi;

const updates: UpdateApi = {
  request: (method: UpdateMethod, params: unknown) => invoke('updates:request', method, params),
  on: (event: UpdateEvent, listener: (data: never) => void) => onUpdates(event, listener),
} as UpdateApi;

const agent = {
  serve: (handler: (call: AgentToolCall) => Promise<unknown>) => {
    ipcRenderer.removeAllListeners('agent:tool');
    ipcRenderer.on('agent:tool', (_: IpcRendererEvent, id: number, call: AgentToolCall) => {
      handler(call).then(
        (result) => ipcRenderer.send('agent:tool-reply', id, { result }),
        (error: unknown) => ipcRenderer.send('agent:tool-reply', id, { error: error instanceof Error ? error.message : String(error) }),
      );
    });
    ipcRenderer.send('agent:tool-ready');
  },
  request: (method: AgentMethod, params: unknown) => invoke('agent:request', method, params),
  on: (event: AgentEvent, listener: (data: never) => void) => onAgent(event, listener),
} as AgentApi;

contextBridge.exposeInMainWorld('terminal', api);
contextBridge.exposeInMainWorld('automation', automation);
contextBridge.exposeInMainWorld('journaling', journaling);
contextBridge.exposeInMainWorld('updates', updates);
contextBridge.exposeInMainWorld('agent', agent);
