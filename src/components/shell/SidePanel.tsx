import { showSide, togglePanel } from '../../lib/commands';
import { openPalette } from '../../lib/palette';
import { useStore } from '../../lib/store';
import { sideTabs, workspace } from '../../lib/workspace';
import { DataWindow } from '../DataWindow';
import { MarketWatch } from '../MarketWatch';
import { Navigator } from '../Navigator';
import { Glyph } from '../ui/Glyph';
import { hintProps } from '../ui/Hint';
import { Segments } from '../ui/Segments';
import { AccountChip } from './AccountChip';
import { PageNav } from './PageNav';
import { StatusLine } from './StatusLine';

interface SidePanelProps {
  // Trade mode and the pages carry the account and the page list; Analysis mode keeps the lists.
  hasNavigation: boolean;
  // The panel stays mounted while it slides away, so hiding is one smooth move.
  isHidden: boolean;
}

// The side panel: who is signed in, where to go, what the market is doing and whether the
// connection is healthy. It is the one panel that stays through every page.
export function SidePanel({ hasNavigation, isHidden }: SidePanelProps) {
  const tab = useStore(workspace, (state) => state.sideTab);
  return (
    <aside className={`glass side mv${isHidden ? ' is-hidden' : ''}`} aria-hidden={isHidden || undefined} aria-label={hasNavigation ? 'Account, pages and watchlist' : 'Watchlist and chart details'}>
      {hasNavigation && (
        <div className="side-top">
          <div className="side-account">
            <AccountChip />
            <button type="button" className="tbtn tap fill-button side-hide" aria-label="Hide side panel" onClick={() => togglePanel('isSideShown')} {...hintProps({ title: 'Hide side panel', shortcut: 'Ctrl+M', description: 'Tucks the side panel away; hold and drag right from the window edge to bring it back.' })}>
              <Glyph name="chevronLeft" size={16} />
            </button>
          </div>
          <button type="button" className="side-search tap" onClick={() => openPalette()}>
            <Glyph name="search" />
            <span>Search</span>
            <span className="kbd">Ctrl K</span>
          </button>
          <PageNav />
        </div>
      )}
      <div className="side-tabs">
        <Segments label="Side panel" value={tab} height={28} options={sideTabs.map((item) => ({ key: item.key, label: item.label, title: `${item.label} (${item.shortcut})` }))} onChange={(key) => showSide(key)} />
      </div>
      <div className="side-body">
        {tab === 'watch' && <MarketWatch />}
        {tab === 'navigator' && <Navigator />}
        {tab === 'data' && <DataWindow />}
      </div>
      <StatusLine />
    </aside>
  );
}
