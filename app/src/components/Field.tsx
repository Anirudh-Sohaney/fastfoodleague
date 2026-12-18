import { useState, type ReactNode } from 'react';
import { Platform, StyleSheet, Text, TextInput, View, type TextInputProps } from 'react-native';
import { colors, fonts, radius, space, type } from '@/theme/tokens';
import { STICKER } from './Sticker';

type Props = TextInputProps & {
  label: string;
  prefix?: string;
  trailing?: ReactNode;
  hint?: string | null;
  error?: boolean;
  big?: boolean;
  /** Screen title already names the field; label stays for screen readers only. */
  hideLabel?: boolean;
  /** Outlined box whose border turns red while typing. */
  sticker?: boolean;
};

export function Field({
  label,
  prefix,
  trailing,
  hint,
  error,
  big,
  hideLabel,
  sticker,
  style,
  onFocus,
  onBlur,
  ...rest
}: Props) {
  const [focused, setFocused] = useState(false);
  return (
    <View style={{ gap: space.sm }}>
      {hideLabel ? null : <Text style={sticker ? type.bodyStrong : type.label}>{label}</Text>}
      <View>
        <View
          style={[
            styles.box,
            big && styles.big,
            styles.sticker,
            focused && { borderColor: colors.primary },
          ]}
        >
          {prefix ? (
            <Text style={[styles.input, big && styles.bigText, { color: colors.textMuted, flex: 0, paddingRight: 1 }]}>
              {prefix}
            </Text>
          ) : null}
          <TextInput
            accessibilityLabel={label}
            placeholderTextColor={colors.lockedIcon}
            selectionColor={colors.primary}
            style={[styles.input, big && styles.bigText, style]}
            onFocus={(e) => {
              setFocused(true);
              onFocus?.(e);
            }}
            onBlur={(e) => {
              setFocused(false);
              onBlur?.(e);
            }}
            {...rest}
          />
          {trailing}
        </View>
      </View>
      {hint ? <Text style={[type.bodySmall, error && { color: colors.leaderText }]}>{hint}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderRadius: radius.cardSm,
    paddingHorizontal: space.lg,
    minHeight: 56,
    gap: 2,
  },
  big: { minHeight: 72 },
  sticker: { borderWidth: STICKER.border, borderColor: colors.text },
  input: {
    flex: 1,
    minWidth: 0,
    fontFamily: fonts.medium,
    fontSize: 18,
    color: colors.text,
    paddingVertical: space.md,
    ...Platform.select({ web: { outlineStyle: 'none' as never } }),
  },
  bigText: { fontFamily: fonts.medium, fontSize: 30 },
});
