import assert from 'node:assert/strict';
import test from 'node:test';
import { applyWindowsGpuPreference, hasDedicatedChoice, isDiscreteAdapter, preferHighPerformanceGpu, queryPreferenceArgs, setPreferenceArgs, storedGpuPreference, type GpuAdapter, type RegRun } from './gpu';

const INTEL_IGPU: GpuAdapter = { vendorId: 0x8086, deviceString: 'Intel(R) UHD Graphics 630' };
const RTX_LAPTOP: GpuAdapter = { vendorId: 0x10de, deviceString: 'NVIDIA GeForce RTX 4060 Laptop GPU' };
const AMD_IGPU: GpuAdapter = { vendorId: 0x1002, deviceString: 'AMD Radeon(TM) Graphics' };
const AMD_DISCRETE: GpuAdapter = { vendorId: 0x1002, deviceString: 'AMD Radeon RX 7600M XT' };
const INTEL_ARC_IGPU: GpuAdapter = { vendorId: 0x8086, deviceString: 'Intel(R) Arc(TM) Graphics' };
const INTEL_ARC_DISCRETE: GpuAdapter = { vendorId: 0x8086, deviceString: 'Intel(R) Arc(TM) A770 Graphics' };
const MICROSOFT_BASIC: GpuAdapter = { vendorId: 0x1414, deviceString: 'Microsoft Basic Render Driver' };

test('only a chip of its own counts as dedicated', () => {
  assert.equal(isDiscreteAdapter(RTX_LAPTOP), true);
  assert.equal(isDiscreteAdapter(AMD_DISCRETE), true);
  assert.equal(isDiscreteAdapter(INTEL_ARC_DISCRETE), true);
  assert.equal(isDiscreteAdapter(INTEL_IGPU), false);
  assert.equal(isDiscreteAdapter(AMD_IGPU), false);
  assert.equal(isDiscreteAdapter(INTEL_ARC_IGPU), false);
  assert.equal(isDiscreteAdapter(MICROSOFT_BASIC), false);
});

test('a dedicated adapter beside an integrated one is a choice worth making', () => {
  assert.equal(hasDedicatedChoice([INTEL_IGPU, RTX_LAPTOP]), true);
  assert.equal(hasDedicatedChoice([INTEL_IGPU, RTX_LAPTOP, MICROSOFT_BASIC]), true);
  assert.equal(hasDedicatedChoice([AMD_IGPU, AMD_DISCRETE]), true);
  // One adapter: the machine already runs on it.
  assert.equal(hasDedicatedChoice([INTEL_IGPU]), false);
  assert.equal(hasDedicatedChoice([INTEL_IGPU, MICROSOFT_BASIC]), false);
  assert.equal(hasDedicatedChoice([INTEL_IGPU, AMD_IGPU]), false);
});

test('the high-performance switch is added once and never overrides a command line choice', () => {
  const switches = new Set<string>();
  const commandLine = {
    appendSwitch: (name: string) => { switches.add(name); },
    hasSwitch: (name: string) => switches.has(name),
  };
  preferHighPerformanceGpu(commandLine, 'win32');
  preferHighPerformanceGpu(commandLine, 'win32');
  assert.deepEqual([...switches], ['force_high_performance_gpu']);

  const lowPower = new Set(['force_low_power_gpu']);
  preferHighPerformanceGpu({ appendSwitch: (name) => { lowPower.add(name); }, hasSwitch: (name) => lowPower.has(name) }, 'win32');
  assert.equal(lowPower.has('force_high_performance_gpu'), false);

  const noGpu = new Set(['disable-gpu']);
  preferHighPerformanceGpu({ appendSwitch: (name) => { noGpu.add(name); }, hasSwitch: (name) => noGpu.has(name) }, 'win32');
  assert.equal(noGpu.has('force_high_performance_gpu'), false);

  // macOS picks the adapter itself.
  const mac = new Set<string>();
  preferHighPerformanceGpu({ appendSwitch: (name) => { mac.add(name); }, hasSwitch: (name) => mac.has(name) }, 'darwin');
  assert.equal(mac.size, 0);
});

test('a stored preference is read the way Windows writes it', () => {
  assert.equal(storedGpuPreference('    GpuPreference=2;'), 'high');
  assert.equal(storedGpuPreference('GpuPreference=1;'), 'power-saving');
  assert.equal(storedGpuPreference('ERROR: The system was unable to find the specified registry key or value.'), 'none');
});

test('the Windows preference is set once for the exe, and Power saving set by hand is respected', async () => {
  const exe = 'C:\\Users\\trader\\AppData\\Local\\Programs\\Tradexium\\Tradexium.exe';
  const calls: string[][] = [];
  const run = (stored: string | null): RegRun => async (args) => {
    calls.push([...args]);
    if (args[0] === 'query' && stored === null) throw new Error('not found');
    return { stdout: args[0] === 'query' ? stored ?? '' : '' };
  };

  const first = await applyWindowsGpuPreference(exe, [INTEL_IGPU, RTX_LAPTOP], run(null), 'win32');
  assert.equal(first, 'applied');
  assert.deepEqual(calls, [queryPreferenceArgs(exe), setPreferenceArgs(exe, true)]);
  assert.deepEqual(setPreferenceArgs(exe, true), ['add', 'HKCU\\Software\\Microsoft\\DirectX\\UserGpuPreferences', '/v', exe, '/t', 'REG_SZ', '/d', 'GpuPreference=2;', '/f']);
  assert.deepEqual(setPreferenceArgs(exe, false), ['add', 'HKCU\\Software\\Microsoft\\DirectX\\UserGpuPreferences', '/v', exe, '/t', 'REG_SZ', '/d', 'GpuPreference=1;', '/f']);

  const again = await applyWindowsGpuPreference(exe, [INTEL_IGPU, RTX_LAPTOP], run('    GpuPreference=2;'), 'win32');
  assert.equal(again, 'unchanged');

  const handmade = await applyWindowsGpuPreference(exe, [INTEL_IGPU, RTX_LAPTOP], run('    GpuPreference=1;'), 'win32');
  assert.equal(handmade, 'is-power-saving');

  // Nothing to choose on a single-adapter machine, and Windows-only.
  assert.equal(await applyWindowsGpuPreference(exe, [INTEL_IGPU], run(null), 'win32'), 'skipped');
  assert.equal(await applyWindowsGpuPreference(exe, [INTEL_IGPU, RTX_LAPTOP], run(null), 'darwin'), 'skipped');

  // A registry that refuses the write is reported, never thrown at the app.
  const failing: RegRun = async (args) => {
    if (args[0] === 'add') throw new Error('access denied');
    throw new Error('not found');
  };
  assert.equal(await applyWindowsGpuPreference(exe, [INTEL_IGPU, RTX_LAPTOP], failing, 'win32'), 'failed');
});
