// GPU selection. A laptop with two adapters (one built into the processor, one dedicated) lets
// Windows and Chromium choose which one draws the app, and the integrated one makes the charts
// stutter. Tradexium asks for the high-performance adapter by itself, so nobody has to change
// Windows' graphics settings or the NVIDIA Control Panel for it.

export interface GpuAdapter {
  readonly vendorId?: number;
  readonly deviceString?: string;
}

// The parts of Electron's CommandLine this needs, so tests can stand in a plain object.
export interface GpuCommandLine {
  appendSwitch(name: string): void;
  hasSwitch(name: string): boolean;
}

const VENDOR_NVIDIA = 0x10de;
const VENDOR_MICROSOFT = 0x1414;

// A Microsoft Basic Render Driver is the software fallback, not a graphics chip.
function isHardwareAdapter(adapter: GpuAdapter): boolean {
  return adapter.vendorId !== VENDOR_MICROSOFT;
}

// A chip of its own rather than one built into the processor. NVIDIA's laptop chips are always
// dedicated (the integrated one is Intel or AMD), AMD's are named Radeon RX / Pro, and Intel's
// dedicated line is Arc A/B with a model number (integrated Arc is plain "Arc Graphics").
const DISCRETE_NAME = /\b(geforce|quadro|rtx|gtx|titan)\b|radeon\s+(rx|pro|vii)\b|\barc(\(tm\))?\s+(a|b|pro)\s*\d/i;

export function isDiscreteAdapter(adapter: GpuAdapter): boolean {
  const name = adapter.deviceString ?? '';
  if (DISCRETE_NAME.test(name)) return true;
  // An NVIDIA chip is never the integrated one (those are Intel or AMD), even unnamed.
  return adapter.vendorId === VENDOR_NVIDIA && !name;
}

// True when the machine has both an integrated and a dedicated adapter, so the choice of adapter
// matters. A machine with one adapter already runs on it.
export function hasDedicatedChoice(devices: readonly GpuAdapter[]): boolean {
  const hardware = devices.filter(isHardwareAdapter);
  return hardware.length > 1 && hardware.some(isDiscreteAdapter);
}

// Chromium's own switch: on a dual-adapter machine it runs the GPU process on the high-performance
// adapter. With only one adapter it changes nothing. Windows and Linux only; macOS switches by itself.
export function preferHighPerformanceGpu(commandLine: GpuCommandLine, platform: NodeJS.Platform = process.platform): void {
  if (platform !== 'win32' && platform !== 'linux') return;
  // A choice made on the command line (or a software-rendering run) is left alone.
  if (commandLine.hasSwitch('force_low_power_gpu') || commandLine.hasSwitch('disable-gpu')) return;
  if (!commandLine.hasSwitch('force_high_performance_gpu')) commandLine.appendSwitch('force_high_performance_gpu');
}

// Where Windows' Settings > System > Display > Graphics stores the per-app GPU choice. Writing it
// for Tradexium's own executable is the same as picking "High performance" there once, and it
// sticks for every process the app starts, including the GPU process.
export const WINDOWS_GPU_PREFERENCE_KEY = 'HKCU\\Software\\Microsoft\\DirectX\\UserGpuPreferences';

export type GpuPreferenceOutcome = 'applied' | 'unchanged' | 'is-power-saving' | 'skipped' | 'failed';

export interface RegResult {
  readonly stdout: string;
}

// Runs `reg query` / `reg add`. Injected so the decision can be tested without touching a registry.
export type RegRun = (args: readonly string[]) => Promise<RegResult>;

const runReg: RegRun = (args) => new Promise((resolve, reject) => {
  // Loaded lazily: the registry is only read on Windows.
  void import('node:child_process').then(({ execFile }) => {
    execFile('reg.exe', [...args], { windowsHide: true }, (error, stdout) => {
      if (error) reject(error);
      else resolve({ stdout });
    });
  }, reject);
});

// The command `reg.exe` needs to read Tradexium's stored preference, if any.
export function queryPreferenceArgs(executable: string): string[] {
  return ['query', WINDOWS_GPU_PREFERENCE_KEY, '/v', executable];
}

export function setPreferenceArgs(executable: string, isHighPerformance: boolean): string[] {
  return ['add', WINDOWS_GPU_PREFERENCE_KEY, '/v', executable, '/t', 'REG_SZ', '/d', isHighPerformance ? 'GpuPreference=2;' : 'GpuPreference=1;', '/f'];
}

// A stored value is "GpuPreference=2;" for High performance, "GpuPreference=1;" for Power saving.
export function storedGpuPreference(stdout: string): 'high' | 'power-saving' | 'none' {
  if (/GpuPreference=2\b/i.test(stdout)) return 'high';
  if (/GpuPreference=1\b/i.test(stdout)) return 'power-saving';
  return 'none';
}

// Makes Windows run Tradexium on the dedicated adapter, once, without anybody opening the
// graphics settings. A Power saving choice somebody set by hand is respected.
export async function applyWindowsGpuPreference(executable: string, devices: readonly GpuAdapter[], run: RegRun = runReg, platform: NodeJS.Platform = process.platform): Promise<GpuPreferenceOutcome> {
  if (platform !== 'win32') return 'skipped';
  if (!hasDedicatedChoice(devices)) return 'skipped';
  if (!executable) return 'skipped';
  try {
    let stored: 'high' | 'power-saving' | 'none' = 'none';
    try {
      stored = storedGpuPreference((await run(queryPreferenceArgs(executable))).stdout);
    } catch {
      // No value yet: Windows has not stored a choice for the app.
    }
    if (stored === 'high') return 'unchanged';
    if (stored === 'power-saving') return 'is-power-saving';
    await run(setPreferenceArgs(executable, true));
    return 'applied';
  } catch {
    return 'failed';
  }
}
