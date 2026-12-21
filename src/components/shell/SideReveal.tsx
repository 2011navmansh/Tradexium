import { useEffect, useRef, type PointerEvent as ReactPointerEvent } from 'react';
import { clampPanelWidth, setPanelWidth, workspace, type SizedPanel, type WorkspaceState } from '../../lib/workspace';

type RevealPanel = Extract<SizedPanel, 'side' | 'inspector'>;

const shownFlag: Record<RevealPanel, 'isSideShown' | 'isToolboxShown'> = {
  side: 'isSideShown',
  inspector: 'isToolboxShown',
};

// The thin strip a hidden panel leaves at the window edge, VS Code style: a three-dot grip in
// the middle. Holding it and dragging toward the middle pulls the panel back, its width following
// the drag until the pointer is released. The drag listens on the window, so the strip can
// unmount the moment the panel appears without killing the gesture.
function PanelReveal({ panel, edge, title }: { panel: RevealPanel; edge: 'left' | 'right'; title: string }) {
  const flag = shownFlag[panel];
  const drag = useRef<{ startX: number; startWidth: number; width: number } | null>(null);

  useEffect(() => {
    // A right-hand panel grows as the pointer moves left, so its drag distance is turned around.
    const pull = (event: globalThis.PointerEvent, startX: number) => (edge === 'left' ? event.clientX - startX : startX - event.clientX);
    const move = (event: globalThis.PointerEvent) => {
      const current = drag.current;
      if (!current) return;
      // A plain press leaves the panel hidden; only a real drag pulls it back.
      if (Math.abs(event.clientX - current.startX) < 4 && !workspace.get()[flag]) return;
      current.width = clampPanelWidth(panel, current.startWidth + pull(event, current.startX));
      document.documentElement.style.setProperty(`--${panel === 'side' ? 'sw' : 'iw'}`, `${current.width}px`);
      if (!workspace.get()[flag]) workspace.set(() => ({ [flag]: true }) as Partial<WorkspaceState>);
    };
    const up = () => {
      const current = drag.current;
      if (!current) return;
      drag.current = null;
      if (workspace.get()[flag]) setPanelWidth(panel, current.width);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
    return () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
    };
  }, [edge, flag, panel]);

  const onPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return;
    event.preventDefault();
    const start = workspace.get().panelWidths[panel];
    drag.current = { startX: event.clientX, startWidth: start, width: start };
  };

  return (
    <div
      className={panel === 'side' ? 'side-reveal' : 'insp-reveal'}
      title={title}
      onPointerDown={onPointerDown}
    />
  );
}

export function SideReveal() {
  return <PanelReveal panel="side" edge="left" title="Hold and drag right to bring the side panel back" />;
}

export function InspectorReveal() {
  return <PanelReveal panel="inspector" edge="right" title="Hold and drag left to bring the trading panel back" />;
}
