import { nextVendorOrderStatus, orderStatusLabel } from './orders';

export type TestResult = { name: string; passed: boolean; durationMs: number; error?: string };

function expectEqual<T>(actual: T, expected: T) {
  if (actual !== expected) throw new Error(`Expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
}

const tests: { name: string; run: () => void }[] = [
  {
    name: 'orderStatusLabel formats snake_case status',
    run: () => expectEqual(orderStatusLabel('out_for_delivery'), 'Out for delivery'),
  },
  {
    name: 'nextVendorOrderStatus advances the order flow',
    run: () => {
      expectEqual(nextVendorOrderStatus('new'), 'confirmed');
      expectEqual(nextVendorOrderStatus('out_for_delivery'), 'delivered');
    },
  },
  {
    name: 'nextVendorOrderStatus rejects terminal/unknown statuses',
    run: () => {
      expectEqual(nextVendorOrderStatus('delivered'), undefined);
      expectEqual(nextVendorOrderStatus('constructor'), undefined);
    },
  },
];

export function runSelfTests(): TestResult[] {
  return tests.map(({ name, run }) => {
    const start = Date.now();
    try {
      run();
      return { name, passed: true, durationMs: Date.now() - start };
    } catch (e) {
      return { name, passed: false, durationMs: Date.now() - start, error: e instanceof Error ? e.message : String(e) };
    }
  });
}
