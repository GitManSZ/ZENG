import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text } from 'react-native';
import { colors } from './theme';

export function Btn({
  label,
  onPress,
  kind = 'primary',
  disabled,
}: {
  label: string;
  onPress: () => void;
  kind?: 'primary' | 'plain' | 'danger';
  disabled?: boolean;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      style={[
        styles.btn,
        kind === 'primary' && { backgroundColor: colors.accent },
        kind === 'plain' && { backgroundColor: colors.card },
        kind === 'danger' && { backgroundColor: colors.card, borderWidth: 1, borderColor: '#C0392B' },
        disabled && { opacity: 0.4 },
      ]}
    >
      <Text
        style={[
          styles.btnText,
          kind === 'primary' && { color: '#000000' },
          kind === 'plain' && { color: colors.text },
          kind === 'danger' && { color: '#C0392B' },
        ]}
      >
        {label}
      </Text>
    </Pressable>
  );
}

export function Muted({ children }: { children: ReactNode }) {
  return <Text style={styles.muted}>{children}</Text>;
}

const styles = StyleSheet.create({
  btn: { paddingVertical: 12, paddingHorizontal: 16, borderRadius: 12, alignItems: 'center' },
  btnText: { fontSize: 16, fontWeight: '600' },
  muted: { fontSize: 14, color: colors.mutedOnBg },
});
