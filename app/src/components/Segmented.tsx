import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { Press } from './ui';
import { colors, outline, radius, space, type } from '@/theme/tokens';

/** Pill tab switch: the selected option fills red. Used for Friends / Everyone. */
export function Segmented<K extends string>({
  options,
  value,
  onChange,
  style,
}: {
  options: readonly { key: K; label: string }[];
  value: K;
  onChange: (next: K) => void;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <View style={[styles.switch, style]} accessibilityRole="tablist">
      {options.map((o) => {
        const on = value === o.key;
        return (
          <Press
            key={o.key}
            onPress={() => onChange(o.key)}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            accessibilityLabel={o.label}
            scaleTo={0.98}
            style={[styles.tab, on && styles.tabOn]}
          >
            <Text style={[styles.text, on && { color: colors.onPrimary }]}>{o.label}</Text>
          </Press>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  switch: {
    flexDirection: 'row',
    padding: space.xs,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
    ...outline,
  },
  tab: { flex: 1, minHeight: 44, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  tabOn: { backgroundColor: colors.primary },
  text: { ...type.chip, fontSize: 15 },
});
