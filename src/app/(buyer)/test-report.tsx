import { useMemo, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { DetailShell } from '@/components/detail-ui';
import { runSelfTests } from '@/lib/self-tests';

export default function TestReport() {
  const [runId, setRunId] = useState(0);
  const results = useMemo(() => runSelfTests(), [runId]);
  const passed = results.filter((r) => r.passed).length;
  const allPassed = passed === results.length;
  return (
    <DetailShell title="Test report">
      <View className={`rounded-3xl p-5 ${allPassed ? 'bg-forest' : 'bg-[#B42318]'}`}>
        <Text className="font-sans text-xl font-bold text-white">{passed}/{results.length} tests passed</Text>
        <Text className="mt-1 font-sans text-sm text-white">{allPassed ? 'All checks succeeded.' : 'Some checks failed.'}</Text>
      </View>
      <View className="mt-5 rounded-3xl border border-line bg-white px-4">
        {results.map((r) => (
          <View key={r.name} className="border-b border-line py-4">
            <Text className="font-sans text-sm font-bold text-ink">{r.passed ? '✅' : '❌'} {r.name}</Text>
            <Text className="mt-1 font-sans text-xs text-muted">{r.passed ? 'Passed' : r.error} · {r.durationMs} ms</Text>
          </View>
        ))}
      </View>
      <Pressable onPress={() => setRunId((n) => n + 1)} className="mt-5 items-center rounded-full bg-forest py-4">
        <Text className="font-sans text-sm font-bold text-white">Run again</Text>
      </Pressable>
    </DetailShell>
  );
}
