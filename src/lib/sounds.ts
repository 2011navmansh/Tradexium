// The cues the terminal plays: the alarm for a fired price alert, the chime for an order that
// filled — a pending order reaching its entry or a trade the trader placed — and the click for
// the trader's own taps: the one-click buy and sell buttons, setting or modifying SL and TP, and
// cancelling an order or exiting a trade.
// The URLs are built from import.meta.url so Vite bundles the sounds as assets and plain node
// test runs can import this file without a module loader for audio.
const urls = {
  alert: new URL('../sounds/alaram.mp3', import.meta.url).href,
  orderFilled: new URL('../sounds/order-filled_6SmfVIV.mp3', import.meta.url).href,
  click: new URL('../sounds/tunetank.com_select-click.wav', import.meta.url).href,
};

export type SoundKind = keyof typeof urls;

const clips = new Map<SoundKind, HTMLAudioElement>();

export function playSound(kind: SoundKind): void {
  // Node test runs have no Audio element; the cue is simply skipped there.
  if (typeof Audio === 'undefined') return;
  let clip = clips.get(kind);
  if (!clip) {
    clip = new Audio(urls[kind]);
    clips.set(kind, clip);
  }
  clip.currentTime = 0;
  // A tick can arrive before the window has seen a click; a rejected autoplay is not worth a log line.
  void clip.play().catch(() => undefined);
}
