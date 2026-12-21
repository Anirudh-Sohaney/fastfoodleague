import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Animated, Easing, Modal, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, floatingShadow, outline, radius, space, type } from '@/theme/tokens';
import { Press, type Icon } from './ui';

/** Cream bottom sheet over a dark scrim. */
export function Sheet({
  visible,
  onClose,
  title,
  children,
  onHidden,
}: {
  visible: boolean;
  onClose: () => void;
  title?: string;
  /** Runs once the sheet has fully gone. Open the next sheet here: iOS can't present one modal while another is still dismissing. */
  onHidden?: () => void;
  children: ReactNode;
}) {
  const insets = useSafeAreaInsets();
  const y = useState(() => new Animated.Value(600))[0];
  const fade = useState(() => new Animated.Value(0))[0];
  const [mounted, setMounted] = useState(visible);
  const hidden = useRef(onHidden);
  useEffect(() => { hidden.current = onHidden; });

  if (visible && !mounted) setMounted(true);

  useEffect(() => {
    if (visible) {
      Animated.parallel([
        // Stiff and well damped: lands in about a quarter second without a long settle.
        Animated.spring(y, { toValue: 0, useNativeDriver: true, damping: 30, stiffness: 420, restDisplacementThreshold: 1, restSpeedThreshold: 4 }),
        Animated.timing(fade, { toValue: 1, duration: 140, useNativeDriver: true }),
      ]).start();
    } else if (mounted) {
      Animated.parallel([
        Animated.timing(y, { toValue: 600, duration: 160, easing: Easing.in(Easing.cubic), useNativeDriver: true }),
        Animated.timing(fade, { toValue: 0, duration: 140, useNativeDriver: true }),
      ]).start(() => {
        setMounted(false);
        // iOS reports this from the Modal's onDismiss, once the native view is really gone.
        if (Platform.OS !== 'ios') hidden.current?.();
      });
    }
  }, [visible, mounted, y, fade]);

  return (
    <Modal transparent visible={mounted} onRequestClose={onClose} onDismiss={onHidden} statusBarTranslucent animationType="none">
      <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: colors.scrim, opacity: fade }]}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel="Close" />
      </Animated.View>
      <Animated.View
        style={[styles.sheet, { paddingBottom: insets.bottom + space.xl, transform: [{ translateY: y }] }]}
        accessibilityViewIsModal
      >
        <View style={styles.grabber} />
        {title ? <Text style={[type.title, { marginBottom: space.lg }]}>{title}</Text> : null}
        {children}
      </Animated.View>
    </Modal>
  );
}

export function SheetAction({
  icon: IconCmp,
  label,
  destructive,
  onPress,
}: {
  icon: Icon;
  label: string;
  destructive?: boolean;
  onPress: () => void;
}) {
  const tint = destructive ? colors.leaderText : colors.text;
  return (
    <Press onPress={onPress} style={styles.action} accessibilityLabel={label}>
      <View style={[styles.actionIcon, destructive && { backgroundColor: colors.loss }]}>
        <IconCmp size={20} color={tint} strokeWidth={2} />
      </View>
      <Text style={[type.bodyStrong, { color: tint }]}>{label}</Text>
    </Press>
  );
}

const styles = StyleSheet.create({
  sheet: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: colors.bg,
    borderTopLeftRadius: radius.hero + 8,
    borderTopRightRadius: radius.hero + 8,
    paddingHorizontal: space.screen,
    paddingTop: space.md,
    ...floatingShadow,
  },
  grabber: {
    alignSelf: 'center',
    width: 40,
    height: 5,
    borderRadius: 3,
    backgroundColor: colors.receiptRule,
    marginBottom: space.xl,
  },
  action: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    minHeight: 56,
    backgroundColor: colors.surface,
    ...outline,
    borderRadius: radius.cardSm,
    paddingHorizontal: space.lg,
    marginBottom: space.sm,
  },
  actionIcon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.divider,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
