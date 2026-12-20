import { useEffect, useRef, type PointerEvent as ReactPointerEvent } from 'react';
import { clampPanelWidth, setPanelWidth, workspace } from '../../lib/workspace';

// The thin strip the hidden side panel leaves at the window edge, VS Code style: a three-dot
// grip in the middle. Holding it and dragging right pulls the panel back, its width following
// the drag until the pointer is released. The drag listens on the window, so the strip can
// unmount the moment the panel appears without killing the gesture.
export function SideReveal() {
  const drag = useRef<{ startX: number; startWidth: number; width: number } | null>(null);

  useEffect(() => {
    const move = (event: globalThis.PointerEvent) => {
      const current = drag.current;
      if (!current) return;
      // A plain press leaves the panel hidden; only a real drag pulls it back.
      if (Math.abs(event.clientX - current.startX) < 4 && !workspace.get().isSideShown) return;
      current.width = clampPanelWidth('side', current.startWidth + (event.clientX - current.startX));
      document.documentElement.style.setProperty('--sw', `${current.width}px`);
      if (!workspace.get().isSideShown) workspace.set(() => ({ isSideShown: true }));
    };
    const up = () => {
      const current = drag.current;
      if (!current) return;
      drag.current = null;
      if (workspace.get().isSideShown) setPanelWidth('side', current.width);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
    return () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
    };
  }, []);

  const onPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return;
    event.preventDefault();
    const start = workspace.get().panelWidths.side;
    drag.current = { startX: event.clientX, startWidth: start, width: start };
  };

  return (
    <div
      className="side-reveal"
      title="Hold and drag right to bring the side panel back"
      onPointerDown={onPointerDown}
    />
  );
}