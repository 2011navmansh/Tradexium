// Quick check: the "Log in" button on the logged-out chip must switch to the accounts page.
import { JSDOM } from 'jsdom';

async function main(): Promise<void> {
  const dom = new JSDOM('<!doctype html><html><body><div id="root"></div></body></html>', { url: 'http://localhost/' });
  const g = globalThis as Record<string, unknown>;
  g.window = dom.window;
  g.document = dom.window.document;
  g.navigator = dom.window.navigator;
  g.HTMLElement = dom.window.HTMLElement;
  g.Element = dom.window.Element;
  g.Node = dom.window.Node;
  g.getComputedStyle = dom.window.getComputedStyle;
  g.requestAnimationFrame = (cb: (t: number) => void) => setTimeout(() => cb(Date.now()), 0);
  g.cancelAnimationFrame = clearTimeout;
  if (!dom.window.ResizeObserver) (dom.window as Record<string, unknown>).ResizeObserver = class { observe(): void {} unobserve(): void {} disconnect(): void {} };
  g.ResizeObserver = (dom.window as Record<string, unknown>).ResizeObserver;
  if (!dom.window.matchMedia) (dom.window as Record<string, unknown>).matchMedia = (query: string) => ({ matches: false, media: query, addEventListener(): void {}, removeEventListener(): void {}, addListener(): void {}, removeListener(): void {}, dispatchEvent(): boolean { return false; }, onchange: null });
  g.matchMedia = (dom.window as Record<string, unknown>).matchMedia;

  // The renderer host: every terminal call resolves to nothing, which is all these modules need
  // to load and to move the stores around.
  const terminalStub = new Proxy({} as Record<string, unknown>, {
    get: (_target, prop) => {
      if (prop === 'then') return undefined;
      return () => Promise.resolve({});
    },
  });
  (dom.window as Record<string, unknown>).terminal = terminalStub;
  g.terminal = terminalStub;

  const reactDom = await import('react-dom/client');
  const react = await import('react');
  const { AccountChip } = await import('../src/components/shell/AccountChip');
  const { workspace } = await import('../src/lib/workspace');
  const { accountsPage } = await import('../src/lib/accounts-page');
  const { session } = await import('../src/lib/session');

  session.set({ account: null, accounts: [], profileId: null, signIn: null, status: null, symbols: {}, positions: [], orders: [] } as never);

  const clickOnce = (label: string): void => {
    const holder = dom.window.document.createElement('div');
    dom.window.document.body.appendChild(holder);
    react.act(() => { reactDom.createRoot(holder).render(react.default.createElement(AccountChip)); });
    const button = holder.querySelector<HTMLButtonElement>('.account-login');
    if (!button) { console.log(`FAIL (${label}): no .account-login button rendered`); return; }
    console.log(`${label}: button says ${JSON.stringify(button.textContent)}`);
    react.act(() => { button.dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true })); });
    console.log(`${label}: after click -> page=${workspace.get().page} view=${JSON.stringify(accountsPage.get().view)}`);
  };

  // Branch 1: no saved account at all — "Connect a trading account".
  workspace.set({ hasTradingAccount: false });
  clickOnce('no saved account');

  // Branch 2: a saved account exists but nobody is signed in — "Not logged in" + "Log in".
  workspace.set({ hasTradingAccount: true });
  clickOnce('saved account, logged out');
  console.log(workspace.get().page === 'accounts' ? 'PASS: login click opens the sign-in form' : 'FAIL: click did not open the sign-in form');
  process.exit(0);
}

void main();
