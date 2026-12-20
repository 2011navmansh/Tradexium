import { Store } from './store';

interface WindowFrame {
  isMaximised: boolean;
}

// Windows has no title bar here, so the app draws the window buttons itself.
// A host without the call (a browser preview) still has a frame of its own, so it gets no buttons.
export const hasWindowButtons = window.terminal.platform !== 'web' && typeof window.terminal.windowAction === 'function';

export const windowFrame = new Store<WindowFrame>({ isMaximised: false });
