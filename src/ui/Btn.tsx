import { Pressable, StyleSheet, Text, type ViewStyle } from 'react-native';

import { C } from './theme';

interface Props {
  label: string;
  onPress?: () => void;
  disabled?: boolean;
  tone?: 'primary' | 'neutral' | 'danger' | 'ok';
  small?: boolean;
  style?: ViewStyle;
}

export function Btn({ label, onPress, disabled, tone = 'neutral', small, style }: Props) {
  const bg = { primary: C.accent, neutral: C.panelLight, danger: C.danger, ok: C.ok }[tone];
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.btn,
        small && styles.small,
        { backgroundColor: bg, opacity: disabled ? 0.4 : pressed ? 0.75 : 1 },
        tone === 'neutral' && styles.outlined,
        style,
      ]}>
      <Text style={[styles.label, small && styles.smallLabel, tone === 'primary' && { color: '#14213d' }]}>
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  btn: { paddingVertical: 12, paddingHorizontal: 16, borderRadius: 10, alignItems: 'center' },
  small: { paddingVertical: 7, paddingHorizontal: 10, borderRadius: 8 },
  label: { color: C.text, fontWeight: '700', fontSize: 16 },
  smallLabel: { fontSize: 13 },
  outlined: { borderWidth: 1, borderColor: 'rgba(244,241,222,0.3)' },
});
