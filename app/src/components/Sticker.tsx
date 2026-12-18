import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { haptic } from '@/lib/haptics';
import { colors, radius, type } from '@/theme/tokens';

/**
 * "Sticker" look borrowed from the logo: thick ink outline plus a hard, unblurred
 * offset shadow. Drawn as a block behind the face (not a native shadow) so it looks
 * the same on iOS, Android and web.
 */
export const STICKER = { border: 2, offset: 4 } as const;

export function StickerShadow({ round = radius.pill, color = colors.text }: { round?: number; color?: string }) {
  return (
    <View
      pointerEvents="none"
      style={[
        StyleSheet.absoluteFill,
        {
          borderRadius: round,
          backgroundColor: color,
          transform: [{ translateX: STICKER.offset }, { translateY: STICKER.offset }],
        },
      ]}
    />
  );
}

/** Outlined pill button. Flat: no shadow, just a light press-in. */
export function StickerButton({
  label,
  onPress,
  fill = colors.primary,
  fg = colors.onPrimary,
  icon,
  disabled,
  style,
}: {
  label: string;
  onPress?: () => void;
  fill?: string;
  fg?: string;
  icon?: ReactNode;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <Pressable
      onPress={onPress}
      onPressIn={() => haptic.tap()}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!disabled }}
      style={[{ opacity: disabled ? 0.45 : 1 }, style]}
    >
      {({ pressed }) => (
        <View style={[s.face, { backgroundColor: fill }, pressed && { transform: [{ scale: 0.98 }], opacity: 0.85 }]}>
          {icon}
          <Text style={[type.button, { color: fg }]}>{label}</Text>
        </View>
      )}
    </Pressable>
  );
}

const s = StyleSheet.create({
  face: {
    minHeight: 54,
    borderRadius: radius.pill,
    borderWidth: STICKER.border,
    borderColor: colors.text,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
    paddingHorizontal: 20,
  },
});
