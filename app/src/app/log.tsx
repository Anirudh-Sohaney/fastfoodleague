import { CameraView, useCameraPermissions } from 'expo-camera';
import { router } from 'expo-router';
import { TrendingUp, X, Zap, ZapOff } from '@/components/icons';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Animated, Platform, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { PaperReceipt, ReceiptCard } from '@/components/Receipt';
import { Button, IconButton, Press } from '@/components/ui';
import { quoteReceipt, sampleParsedReceipt } from '@/data/mockServer';
import { VISIT_CAP_LABEL } from '@/data/rules';
import { useGameplayStore, useStore } from '@/data/store';
import type { ParsedReceipt, ReceiptQuote } from '@/data/types';
import { money } from '@/lib/format';
import { haptic } from '@/lib/haptics';
import { syncReminder } from '@/lib/reminder';
import { colors, floatingShadow, fonts, radius, space, type } from '@/theme/tokens';

type Phase = 'aim' | 'reading' | 'confirm' | 'failed';

export default function Log() {
  const insets = useSafeAreaInsets();
  const { height: winH } = useWindowDimensions();
  // Fit the receipt frame between the top controls and the shutter.
  const frameH = Math.min(470, winH - insets.top - insets.bottom - 280);
  const frameW = Math.round(frameH * 0.6);
  const store = useGameplayStore();
  const { reminder } = useStore();
  const [permission, requestPermission] = useCameraPermissions();
  const [torch, setTorch] = useState(false);
  const [phase, setPhase] = useState<Phase>('aim');
  const [receipt, setReceipt] = useState<ParsedReceipt | null>(null);
  const cameraRef = useRef<CameraView>(null);
  const live = Platform.OS !== 'web' && permission?.granted;

  useEffect(() => {
    if (store.isDemo && Platform.OS !== 'web' && permission && !permission.granted && permission.canAskAgain) requestPermission();
  }, [store.isDemo, permission, requestPermission]);

  const quote = useMemo<ReceiptQuote | null>(
    () => (store.isDemo && receipt ? quoteReceipt(receipt) : null),
    [store.isDemo, receipt],
  );

  const shoot = async () => {
    if (!store.isDemo) return;
    haptic.shutter();
    setPhase('reading');
    try {
      if (live) await cameraRef.current?.takePictureAsync({ quality: 0.6, skipProcessing: false });
    } catch {
      // Fall through to the sample parse while the ML Kit pipeline is pending.
    }
    // TODO(receipt-pipeline): run ML Kit text recognition and the chain parsers here.
    setTimeout(() => {
      setReceipt(sampleParsedReceipt());
      setPhase('confirm');
    }, 900);
  };

  const rescan = () => {
    setReceipt(null);
    setPhase('aim');
  };

  const logIt = () => {
    if (!receipt || !quote) return;
    haptic.success();
    store.logReceipt(receipt, quote);
    // The PRD's moment for the notification prompt: right after a logged run.
    syncReminder(reminder, true);
    router.dismissTo('/feed');
  };

  const dimmed = phase === 'confirm' || phase === 'failed';

  if (!store.isDemo) return (
    <View style={[styles.root, {justifyContent:'center',padding:space.screen,gap:space.lg}]}>
      <Text style={[type.title,{color:colors.cameraText}]}>Receipt scanning is coming next.</Text>
      <Text style={[type.body,{color:colors.cameraText}]}>Your league is connected. Receipt logging will open when verification is ready.</Text>
      <Button label="Back to The Block" onPress={() => router.dismissTo('/feed')} />
    </View>
  );

  return (
    <View style={styles.root}>
      {live ? (
        <CameraView
          ref={cameraRef}
          style={StyleSheet.absoluteFill}
          facing="back"
          enableTorch={torch}
          animateShutter={false}
        />
      ) : null}

      <View style={[styles.top, { paddingTop: insets.top + space.md }, dimmed && styles.dim]}>
        <IconButton
          icon={X}
          label="Close"
          onPress={() => router.back()}
          fill={colors.cameraChrome}
          tint={colors.cameraText}
        />
        <IconButton
          icon={torch ? Zap : ZapOff}
          label={torch ? 'Flash on' : 'Flash off'}
          onPress={() => setTorch((t) => !t)}
          fill={colors.cameraChrome}
          tint={torch ? colors.highlight : colors.cameraText}
        />
      </View>

      <View style={[styles.stage, dimmed && styles.dim]}>
        <View style={[styles.frame, { width: frameW, height: frameH }]}>
          {!live ? (
            <View style={[styles.paperWrap, { transform: [{ scale: frameH / 500 }] }]}>
              <PaperReceipt receipt={sampleParsedReceipt()} />
            </View>
          ) : null}
          <Corner style={{ top: 0, left: 0 }} />
          <Corner style={{ top: 0, right: 0, transform: [{ scaleX: -1 }] }} />
          <Corner style={{ bottom: 0, left: 0, transform: [{ scaleY: -1 }] }} />
          <Corner style={{ bottom: 0, right: 0, transform: [{ scale: -1 }] }} />
        </View>
        <View style={styles.status}>
          {phase === 'reading' ? <ActivityIndicator color={colors.cameraText} size="small" /> : null}
          <Text style={styles.statusText}>{phase === 'reading' ? 'Reading receipt' : 'Total and time in frame'}</Text>
        </View>
      </View>

      <View style={[styles.bottom, { paddingBottom: insets.bottom + space.xxl }]}>
        {Platform.OS !== 'web' && permission && !permission.granted && !permission.canAskAgain ? (
          <Text style={styles.statusText}>Camera access is off. Turn it on in Settings to log receipts.</Text>
        ) : (
          <Press
            onPress={shoot}
            haptics={false}
            disabled={phase !== 'aim'}
            scaleTo={0.9}
            accessibilityLabel="Take photo"
            style={styles.shutterRing}
          >
            <View style={styles.shutter} />
          </Press>
        )}
      </View>

      {dimmed ? (
        <View style={[StyleSheet.absoluteFill, { backgroundColor: colors.scrim }]} pointerEvents="none" />
      ) : null}

      {phase === 'confirm' && receipt && quote ? (
        <ConfirmSheet receipt={receipt} quote={quote} onRescan={rescan} onLog={logIt} bottomInset={insets.bottom} />
      ) : null}
      {phase === 'failed' ? <FailedSheet onRescan={rescan} bottomInset={insets.bottom} /> : null}
    </View>
  );
}

function Corner({ style }: { style: object }) {
  return <View style={[styles.corner, style]} />;
}

function useSlideUp() {
  const y = useState(() => new Animated.Value(500))[0];
  useEffect(() => {
    Animated.spring(y, { toValue: 0, useNativeDriver: true, damping: 22, stiffness: 220 }).start();
  }, [y]);
  return y;
}

/** Keep frame-by-frame number updates inside the text, away from the receipt and actions. */
function ReceiptPoints({ target }: { target: number }) {
  const v = useState(() => new Animated.Value(0))[0];
  const [n, setN] = useState(0);
  useEffect(() => {
    const id = v.addListener(({ value }) => setN(Math.round(value)));
    Animated.timing(v, { toValue: target, duration: 500, delay: 200, useNativeDriver: false }).start();
    return () => v.removeListener(id);
  }, [target, v]);
  return <Text style={styles.pointsValue}>+{n} pts</Text>;
}

function ConfirmSheet({
  receipt,
  quote,
  onRescan,
  onLog,
  bottomInset,
}: {
  receipt: ParsedReceipt;
  quote: ReceiptQuote;
  onRescan: () => void;
  onLog: () => void;
  bottomInset: number;
}) {
  const store = useGameplayStore();
  const y = useSlideUp();

  const passLine = useMemo(() => {
    if (quote.points === 0) return null;
    const me = store.profiles.find((p) => p.id === store.me.id)!;
    const after = me.totalPoints + quote.points;
    const passed = store.profiles
      .filter((p) => p.id !== store.me.id && p.totalPoints >= me.totalPoints && p.totalPoints < after)
      .sort((a, b) => b.totalPoints - a.totalPoints);
    if (passed.length === 0) return null;
    const newRank = store.profiles.filter((p) => p.id !== store.me.id && p.totalPoints >= after).length + 1;
    return `Passes ${passed[0].firstName} for #${newRank}`;
  }, [quote.points, store.profiles, store.me.id]);

  const capped = quote.countedCents < receipt.totalCents;
  const boost = quote.multiplier > 1 ? 'Power Day' : 'after a rivalry loss';
  const breakdown = capped
    ? `${money(receipt.totalCents)} order · only ${VISIT_CAP_LABEL} counts${quote.multiplier === 1 ? '' : ` · × ${quote.multiplier} ${boost}`}`
    : quote.multiplier === 1
      ? `1 point per dollar on a ${money(receipt.totalCents)} order`
      : `${money(receipt.totalCents)} × ${quote.multiplier} ${boost}`;

  return (
    <Animated.View style={[styles.sheet, { paddingBottom: bottomInset + space.lg, transform: [{ translateY: y }] }]}>
      <View style={styles.grabber} />
      <Text style={[type.display, { marginBottom: space.xl }]}>Look right?</Text>

      <ReceiptCard receipt={receipt} />

      <View style={styles.points} accessible accessibilityLabel={`Plus ${quote.points} points. ${breakdown}`}>
        <ReceiptPoints target={quote.points} />
        <Text style={styles.pointsWhy}>{breakdown}</Text>
        {passLine ? (
          <View style={styles.passRow}>
            <TrendingUp size={18} color={colors.text} strokeWidth={2.5} />
            <Text style={styles.pointsPass}>{passLine}</Text>
          </View>
        ) : null}
      </View>

      <View style={styles.actions}>
        <Button label="Rescan" variant="soft" style={{ flex: 1 }} onPress={onRescan} />
        <Button label="Log it" style={{ flex: 1 }} onPress={onLog} />
      </View>
      <Text style={[type.bodySmall, styles.footnote]}>Photo deleted after 24 hours.</Text>
    </Animated.View>
  );
}

function FailedSheet({ onRescan, bottomInset }: { onRescan: () => void; bottomInset: number }) {
  const y = useSlideUp();
  return (
    <Animated.View style={[styles.sheet, { paddingBottom: bottomInset + space.lg, transform: [{ translateY: y }] }]}>
      <View style={styles.grabber} />
      <Text style={[type.display, { marginBottom: space.sm }]}>Couldn’t read the receipt</Text>
      <Text style={[type.bodySmall, { marginBottom: space.xl }]}>
        Flatten it out, get the total and time in frame, and try again.
      </Text>
      <Button label="Rescan" onPress={onRescan} />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.camera },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: space.screen },
  dim: { opacity: 0.5 },
  stage: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: space.xxl },
  frame: { alignItems: 'center', justifyContent: 'center' },
  paperWrap: { position: 'absolute' },
  corner: {
    position: 'absolute',
    width: 44,
    height: 44,
    borderTopWidth: 4,
    borderLeftWidth: 4,
    borderColor: colors.win,
    borderTopLeftRadius: 14,
  },
  status: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    backgroundColor: colors.cameraChrome,
    borderRadius: radius.pill,
    paddingHorizontal: space.lg,
    paddingVertical: space.sm,
    minHeight: 36,
  },
  statusText: { ...type.body, color: colors.cameraText, textAlign: 'center' },
  bottom: { alignItems: 'center', paddingTop: space.lg, paddingHorizontal: space.screen },
  shutterRing: {
    width: 84,
    height: 84,
    borderRadius: 42,
    borderWidth: 5,
    borderColor: colors.cameraText,
    alignItems: 'center',
    justifyContent: 'center',
  },
  shutter: { width: 64, height: 64, borderRadius: 32, backgroundColor: colors.primary },
  sheet: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: colors.bg,
    borderTopLeftRadius: 32,
    borderTopRightRadius: 32,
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
  points: {
    backgroundColor: colors.highlight,
    borderRadius: radius.card,
    padding: space.xl,
    marginTop: space.lg,
    gap: 2,
  },
  pointsValue: {
    fontFamily: fonts.medium,
    fontSize: 30,
    lineHeight: 36,
    color: colors.text,
    fontVariant: ['tabular-nums'],
  },
  pointsWhy: { fontFamily: fonts.medium, fontSize: 15, color: colors.text },
  passRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: space.sm },
  pointsPass: { fontFamily: fonts.medium, fontSize: 15, color: colors.text },
  actions: { flexDirection: 'row', gap: space.md, marginTop: space.lg },
  footnote: { textAlign: 'center', marginTop: space.lg },
});
