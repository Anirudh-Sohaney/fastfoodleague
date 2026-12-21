import { useEffect, useState, type ComponentType, type ReactNode } from 'react';
import {
  Animated,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
  type PressableProps,
  type StyleProp,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import type { LucideProps } from 'lucide-react-native';
import { Image } from 'expo-image';
import type { AvatarTone, Photo } from '@/data/types';
import { haptic } from '@/lib/haptics';
import { colors, fonts, outline, radius, space, type } from '@/theme/tokens';
import { reduceMotionNow } from '@/lib/motion';

export type Icon = ComponentType<LucideProps>;

// ---------- Press: every tappable thing shrinks a touch on press ----------

type PressProps = Omit<PressableProps, 'style'> & {
  style?: StyleProp<ViewStyle>;
  scaleTo?: number;
  haptics?: boolean;
};

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

export function Press({
  style,
  scaleTo = 0.97,
  haptics = true,
  onPressIn,
  onPressOut,
  onPress,
  children,
  ...rest
}: PressProps) {
  const scale = useState(() => new Animated.Value(1))[0];
  const to = (v: number) =>
    Animated.spring(scale, {
      toValue: v,
      useNativeDriver: Platform.OS !== 'web',
      damping: 18,
      stiffness: 300,
      mass: 1,
    }).start();
  return (
    <AnimatedPressable
      accessibilityRole="button"
      onPressIn={(e) => {
        to(scaleTo);
        onPressIn?.(e);
      }}
      onPressOut={(e) => {
        to(1);
        onPressOut?.(e);
      }}
      onPress={(e) => {
        if (haptics) haptic.tap();
        onPress?.(e);
      }}
      style={[style, { transform: [{ scale }] }]}
      {...rest}
    >
      {children as ReactNode}
    </AnimatedPressable>
  );
}

// ---------- Avatar ----------

// Avatars stay neutral so red (action, #1), green (leading) and yellow (points) keep their meaning.
const toneFill: Record<AvatarTone, string> = {
  primary: colors.text,
  win: colors.lockedBadge,
  highlight: colors.divider,
  soft: colors.lockedBadge,
  ink: colors.text,
};

export function Avatar({
  name,
  tone,
  size = 44,
  round,
  outlined,
  photo,
}: {
  name: string;
  tone: AvatarTone;
  size?: number;
  /** Corner radius; defaults to a circle. */
  round?: number;
  /** Ink outline, for large squircle avatars on cards. */
  outlined?: boolean;
  /** Approved profile photo (self and friends only); the initial shows underneath while it loads. */
  photo?: Photo | null;
}) {
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no"
      style={{
        width: size,
        height: size,
        borderRadius: round ?? size / 2,
        backgroundColor: toneFill[tone],
        ...(outlined ? outline : null),
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Text
        style={{
          fontFamily: fonts.medium,
          fontSize: Math.round(size * 0.4),
          color: tone === 'ink' || tone === 'primary' ? colors.surface : colors.text,
        }}
      >
        {name.replace(/^@/, '').charAt(0).toUpperCase()}
      </Text>
      {photo ? (
        <Image
          source={{ uri: photo.uri, cacheKey: photo.key }}
          cachePolicy="memory-disk"
          recyclingKey={photo.key}
          transition={120}
          style={{ position: 'absolute', width: '100%', height: '100%', borderRadius: round ?? size / 2 }}
        />
      ) : null}
    </View>
  );
}

// ---------- Text helpers ----------

export function ScreenTitle({ children, right }: { children: ReactNode; right?: ReactNode }) {
  return (
    <View style={s.titleRow}>
      <Text accessibilityRole="header" style={s.display}>
        {children}
      </Text>
      {right}
    </View>
  );
}

export function SectionLabel({ children, style }: { children: ReactNode; style?: StyleProp<TextStyle> }) {
  return (
    <Text accessibilityRole="header" style={[type.label, s.sectionLabel, style]}>
      {children}
    </Text>
  );
}

export function Num({ children, style }: { children: ReactNode; style?: StyleProp<TextStyle> }) {
  return <Text style={[type.number, s.tabular, style]}>{children}</Text>;
}

// ---------- Containers ----------

export function Card({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[s.card, style]}>{children}</View>;
}

export function Divider({ inset = 0 }: { inset?: number }) {
  return <View style={{ height: 1, backgroundColor: colors.divider, marginLeft: inset }} />;
}

// ---------- Buttons ----------

type ButtonVariant = 'primary' | 'soft' | 'win' | 'surface' | 'ink';

const buttonFill: Record<ButtonVariant, string> = {
  primary: colors.primary,
  soft: colors.divider,
  win: colors.win,
  surface: colors.surface,
  ink: colors.text,
};

export function Button({
  label,
  onPress,
  variant = 'primary',
  icon: IconCmp,
  disabled,
  style,
  compact,
}: {
  label: string;
  onPress?: () => void;
  variant?: ButtonVariant;
  icon?: Icon;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
  compact?: boolean;
}) {
  const fg = variant === 'ink' ? colors.surface : variant === 'primary' ? colors.onPrimary : colors.text;
  return (
    <Press
      onPress={onPress}
      disabled={disabled}
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!disabled }}
      style={[
        s.button,
        compact && s.buttonCompact,
        { backgroundColor: disabled ? colors.divider : buttonFill[variant] },
        style,
      ]}
    >
      {IconCmp ? <IconCmp size={20} color={fg} strokeWidth={2.25} /> : null}
      <Text style={[type.button, compact && { fontSize: 14 }, { color: disabled ? colors.textMuted : fg }]}>
        {label}
      </Text>
    </Press>
  );
}

export function IconButton({
  icon: IconCmp,
  label,
  onPress,
  tint = colors.text,
  fill = 'transparent',
  size = 48,
  badge,
}: {
  icon: Icon;
  label: string;
  onPress?: () => void;
  tint?: string;
  fill?: string;
  size?: number;
  badge?: boolean;
}) {
  return (
    <Press
      onPress={onPress}
      accessibilityLabel={label}
      hitSlop={4}
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: fill,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <IconCmp size={24} color={tint} strokeWidth={2} />
      {badge ? <View style={s.dot} /> : null}
    </Press>
  );
}

// ---------- Chips and tags ----------

export function PointsChip({ points, style }: { points: number; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[s.chip, style]} accessibilityLabel={`plus ${points} points`}>
      <Text style={[type.chip, s.tabular]}>+{points}</Text>
    </View>
  );
}

export function Tag({ label, fill }: { label: string; fill: string }) {
  return (
    <View style={[s.tag, { backgroundColor: fill }]}>
      <Text style={[type.label, { color: colors.text, fontFamily: fonts.medium }]}>{label}</Text>
    </View>
  );
}

// ---------- Bars ----------

/** Two-sided bar for a rivalry. Animates to the new split when points change. */
export function SplitBar({
  left,
  right,
  height = 12,
  track,
}: {
  left: number;
  right: number;
  height?: number;
  track?: string;
}) {
  const total = left + right;
  const share = total === 0 ? 0.5 : left / total;
  const anim = useState(() => new Animated.Value(share))[0];
  useEffect(() => {
    let cancelled = false;
    reduceMotionNow().then((reduce) => {
      if (cancelled) return;
      if (reduce) anim.setValue(share);
      else Animated.timing(anim, { toValue: share, duration: 500, useNativeDriver: false }).start();
    });
    return () => {
      cancelled = true;
    };
  }, [share, anim]);
  return (
    <View
      style={{
        height,
        borderRadius: height,
        backgroundColor: track ?? colors.text,
        overflow: 'hidden',
        flexDirection: 'row',
      }}
    >
      <Animated.View
        style={{
          width: anim.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] }),
          backgroundColor: colors.primary,
          borderTopRightRadius: 2,
          borderBottomRightRadius: 2,
        }}
      />
    </View>
  );
}

export function ProgressBar({ value, total }: { value: number; total: number }) {
  return (
    <View style={s.progressTrack}>
      <View style={[s.progressFill, { width: `${Math.min(100, (value / total) * 100)}%` }]} />
    </View>
  );
}

// ---------- Empty state ----------

/** `note` replaces the action button when there's nothing to do yet (and says why). */
export function EmptyState({
  title,
  action,
  onPress,
  note,
  icon: IconCmp,
}: {
  title: string;
  action?: string;
  onPress?: () => void;
  note?: string;
  icon: Icon;
}) {
  return (
    <Card style={s.empty}>
      <View style={s.emptyIcon}>
        <IconCmp size={26} color={colors.text} strokeWidth={2} />
      </View>
      <Text style={[type.title, { textAlign: 'center' }]}>{title}</Text>
      {note ? <Text style={[type.bodySmall, { textAlign: 'center' }]}>{note}</Text> : null}
      {action && onPress ? <Button label={action} onPress={onPress} style={{ alignSelf: 'stretch' }} /> : null}
    </Card>
  );
}

const s = StyleSheet.create({
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 56,
    marginBottom: space.xl,
  },
  display: { ...type.display, fontSize: 32, lineHeight: 38, flexShrink: 1 },
  sectionLabel: { marginTop: space.xxl + 4, marginBottom: space.md },
  tabular: { fontVariant: ['tabular-nums'] },
  card: { backgroundColor: colors.surface, borderRadius: radius.card, overflow: 'hidden', ...outline },
  button: {
    minHeight: 52,
    paddingHorizontal: space.xl,
    borderRadius: radius.button + 4,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.sm,
  },
  buttonCompact: { minHeight: 44, paddingHorizontal: space.lg, borderRadius: radius.pill },
  chip: {
    backgroundColor: colors.highlight,
    borderRadius: radius.pill,
    paddingHorizontal: space.md,
    paddingVertical: 6,
    minWidth: 52,
    alignItems: 'center',
  },
  tag: { borderRadius: 8, paddingHorizontal: space.sm + 2, paddingVertical: 4 },
  dot: {
    position: 'absolute',
    top: 11,
    right: 12,
    width: 9,
    height: 9,
    borderRadius: 5,
    backgroundColor: colors.primary,
    borderWidth: 2,
    borderColor: colors.bg,
  },
  progressTrack: {
    height: 6,
    borderRadius: 3,
    backgroundColor: colors.divider,
    overflow: 'hidden',
    alignSelf: 'stretch',
  },
  progressFill: { height: 6, borderRadius: 3, backgroundColor: colors.text },
  empty: { padding: space.xxl, alignItems: 'center', gap: space.lg },
  emptyIcon: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: colors.divider,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
