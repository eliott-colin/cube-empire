import { Pressable, StyleSheet, Text, View } from 'react-native';

import { TRIBES } from '@/game/data';
import type { TribeId } from '@/game/types';
import { C } from './theme';

export function TribePicker({ value, onChange, exclude = [] }: { value: TribeId; onChange: (t: TribeId) => void; exclude?: TribeId[] }) {
  return (
    <View style={styles.grid}>
      {Object.values(TRIBES)
        .filter((t) => !exclude.includes(t.id) || t.id === value)
        .map((t) => (
          <Pressable
            key={t.id}
            onPress={() => onChange(t.id)}
            accessibilityRole="button"
            accessibilityLabel={t.name}
            style={[styles.item, { borderColor: value === t.id ? C.accent : 'transparent' }]}>
            <View style={[styles.sw, { backgroundColor: t.color }]} />
            <View style={{ flex: 1 }}>
              <Text style={styles.name}>
                {t.name}
                {t.special ? ' (spéciale)' : ''}
              </Text>
              <Text style={styles.desc}>{t.description}</Text>
            </View>
          </Pressable>
        ))}
    </View>
  );
}

export function Segmented<T extends string | number>({ options, value, onChange }: { options: { v: T; label: string }[]; value: T; onChange: (v: T) => void }) {
  return (
    <View style={styles.seg}>
      {options.map((o) => (
        <Pressable key={String(o.v)} onPress={() => onChange(o.v)} style={[styles.segItem, value === o.v && styles.segOn]}>
          <Text style={[styles.segText, value === o.v && { color: C.bg }]}>{o.label}</Text>
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  grid: { gap: 8 },
  item: { flexDirection: 'row', gap: 10, alignItems: 'center', backgroundColor: C.panel, borderRadius: 10, padding: 10, borderWidth: 2 },
  sw: { width: 26, height: 26, borderRadius: 5 },
  name: { color: C.text, fontWeight: '800' },
  desc: { color: C.muted, fontSize: 12 },
  seg: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  segItem: { paddingVertical: 8, paddingHorizontal: 12, borderRadius: 8, backgroundColor: C.panelLight },
  segOn: { backgroundColor: C.accent },
  segText: { color: C.text, fontWeight: '700' },
});
