import { useStore } from '../../lib/store';
import { updateStore } from '../../lib/updates';
import { offeredSettingsSections, workspace, type SettingsSection } from '../../lib/workspace';
import { AboutSection } from '../settings/AboutSection';
import { AppearanceControls } from '../settings/AppearanceControls';
import { ChartSection } from '../settings/ChartSection';
import { ConnectionSection } from '../settings/ConnectionSection';
import { ShortcutsSection } from '../settings/ShortcutsSection';
import { TradingViewSection } from '../settings/TradingViewSection';
import { UpdatesSection } from '../settings/UpdatesSection';

const sectionIcons: Readonly<Record<SettingsSection, string>> = {
  appearance: 'M8 2.5a5.5 5.5 0 100 11a5.5 5.5 0 000-11zM8 2.5v11M8 5a3 3 0 010 6',
  chart: 'M5 2v3M5 11v3M11 1v2M11 10v4M3.2 5h3.6v6H3.2zM9.2 3h3.6v7H9.2z',
  tradingview: 'M3 6h10l-2.5-2.5M13 10H3l2.5 2.5',
  connection: 'M8 2.5a5.5 5.5 0 100 11a5.5 5.5 0 000-11zM2.5 8h11M8 2.5c2 1.8 2 9.2 0 11M8 2.5c-2 1.8-2 9.2 0 11',
  updates: 'M8 2.5v7M5 7l3 3 3-3M3 12.5h10',
  shortcuts: 'M2 4.5h12v7H2zM4.5 7h1M7.5 7h1M10.5 7h1M5 9.5h6',
  about: 'M8 2.5a5.5 5.5 0 100 11a5.5 5.5 0 000-11zM8 7.5v3.5M8 5v.5',
};

type NoteTone = 'plain' | 'warn' | 'good';

interface SectionNote {
  readonly text: string;
  readonly tone: NoteTone;
}

const quiet = (text: string): SectionNote => ({ text, tone: 'plain' });

// A note shows only beside a section that needs the person or is busy; the rest say nothing.
function useSectionNotes(): Partial<Record<SettingsSection, SectionNote>> {
  const update = useStore(updateStore, (state) => state.state);
  const updateNote: SectionNote | undefined = update?.phase === 'downloaded' ? { text: 'Ready', tone: 'good' }
    : update?.phase === 'available' && update.version ? { text: update.version, tone: 'warn' }
    : update?.phase === 'downloading' ? quiet(`${Math.floor(update.percent)}%`)
    : undefined;
  return { updates: updateNote };
}

interface SectionBodyProps {
  section: SettingsSection;
}

function SectionBody({ section }: SectionBodyProps) {
  switch (section) {
    case 'appearance': return <AppearanceControls />;
    case 'chart': return <ChartSection />;
    case 'tradingview': return <TradingViewSection />;
    case 'connection': return <ConnectionSection />;
    case 'updates': return <UpdatesSection />;
    case 'shortcuts': return <ShortcutsSection />;
    case 'about': return <AboutSection />;
  }
}

// Settings is a full page with its sections on the left. Everything applies at once; there is no
// Save for the page.
export function SettingsPage() {
  const section = useStore(workspace, (state) => state.settingsSection);
  const notes = useSectionNotes();
  return (
    <div className="settings-page">
      <aside className="settings-nav" aria-label="Settings sections">
        <h1 className="h2">Settings</h1>
        <nav aria-label="Sections">
          {offeredSettingsSections.map((item) => {
            const isOn = item.key === section;
            const note = notes[item.key];
            return (
              <button key={item.key} type="button" className={`settings-nav-row row tap${isOn ? ' is-sel' : ''}`} aria-current={isOn ? 'page' : undefined} onClick={() => workspace.set({ settingsSection: item.key })}>
                <svg className="ic" width="16" height="16" viewBox="0 0 16 16" aria-hidden="true" focusable="false"><path d={sectionIcons[item.key]} /></svg>
                <span>{item.label}</span>
                {note?.text && <span className={`settings-nav-note is-${note.tone}`}>{note.text}</span>}
              </button>
            );
          })}
        </nav>
        <p>Changes apply at once, in every window.</p>
      </aside>
      <main className="settings-main scroll">
        <SectionBody key={section} section={section} />
      </main>
    </div>
  );
}
