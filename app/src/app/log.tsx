import { CameraView, useCameraPermissions } from 'expo-camera';
import { router } from 'expo-router';
import { TrendingUp, X, Zap, ZapOff } from '@/components/icons';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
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
import type { ReadReceipt } from '@/lib/receipt/parse';
import { captureToken, previewMultiplier, readPhoto, submitReceipt, toParsed, type CaptureToken } from '@/lib/receipt/scan';
import { syncReminder } from '@/lib/reminder';
import { colors, floatingShadow, fonts, radius, space, type } from '@/theme/tokens';

type Phase = 'aim' | 'reading' | 'confirm' | 'sending' | 'notice';
type Notice = { title: string; body: string; action: string; onPress: () => void };

const UNREADABLE = 'Flatten it out, get the total and time in frame, and try again.';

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
  const [notice, setNotice] = useState<Notice | null>(null);
  const [multiplier, setMultiplier] = useState(1);
  const cameraRef = useRef<CameraView>(null);
  // Real accounts: what ML Kit read, the photo it came from, and this camera session's token.
  const readRef = useRef<{ receipt: ReadReceipt; text: string; photo: { uri: string; width: number } } | null>(null);
  const tokenRef = useRef<Promise<CaptureToken | null> | null>(null);
  const live = Platform.OS !== 'web' && permission?.granted;
  const isDemo = store.isDemo;
  const refresh = store.backend?.refresh;

  useEffect(() => {
    if (Platform.OS !== 'web' && permission && !permission.granted && permission.canAskAgain) requestPermission();
  }, [permission, requestPermission]);

  // The PRD's capture token: asked for when the camera opens, single use, 5 minutes.
  useEffect(() => {
    if (isDemo) return;
    tokenRef.current = captureToken();
    previewMultiplier().then(setMultiplier);
  }, [isDemo]);

  const freshToken = useCallback(async () => {
    const current = await tokenRef.current;
    if (current && current.expiresAt - Date.now() > 20_000) return current;
    tokenRef.current = captureToken();
    return tokenRef.current;
  }, []);

  const quote = useMemo<ReceiptQuote | null>(
    () => (receipt ? quoteReceipt(receipt, isDemo ? 1 : multiplier) : null),
    [isDemo, receipt, multiplier],
  );

  const rescan = useCallback(() => {
    setReceipt(null);
    setNotice(null);
    readRef.current = null;
    setPhase('aim');
  }, []);

  const show = useCallback((n: Notice) => {
    setNotice(n);
    setPhase('notice');
  }, []);

  const unreadable = useCallback(
    () => show({ title: 'Couldn’t read the receipt', body: UNREADABLE, action: 'Rescan', onPress: rescan }),
    [show, rescan],
  );

  const shoot = async () => {
    haptic.shutter();
    setPhase('reading');
    if (isDemo) {
      try {
        if (live) await cameraRef.current?.takePictureAsync({ quality: 0.6, skipProcessing: false });
      } catch {
        // The demo always shows the sample receipt.
      }
      setTimeout(() => {
        setReceipt(sampleParsedReceipt());
        setPhase('confirm');
      }, 900);
      return;
    }
    if (!live) return unreadable();
    let picture: { uri: string; width: number } | undefined;
    try {
      picture = await cameraRef.current?.takePictureAsync({ quality: 0.8 });
    } catch {
      picture = undefined;
    }
    if (!picture) return unreadable();
    const read = await readPhoto(picture.uri);
    if (read === 'unavailable') {
      return show({
        title: 'Scanning isn’t in this version',
        body: 'Expo Go can’t read receipts. Logging works in the full app, coming soon on TestFlight.',
        action: 'OK',
        onPress: rescan,
      });
    }
    if (!read?.parsed.ok) return unreadable();
    readRef.current = { receipt: read.parsed.receipt, text: read.text, photo: { uri: picture.uri, width: picture.width } };
    setReceipt(toParsed(read.parsed.receipt));
    setPhase('confirm');
  };

  const done = useCallback(() => {
    void refresh?.();
    // The PRD's moment for the notification prompt: right after a logged run.
    syncReminder(reminder, true);
    router.dismissTo('/feed');
  }, [refresh, reminder]);

  const send = async () => {
    const read = readRef.current;
    if (!read) return;
    setPhase('sending');
    const token = await freshToken();
    if (!token) {
      return show({ title: 'Couldn’t send the receipt', body: 'Check your connection and try again.', action: 'Try again', onPress: send });
    }
    const outcome = await submitReceipt(store.me.id, token.token, read.photo, read.receipt, read.text);
    // Only retry and rescan stay in the camera and need a fresh token.
    tokenRef.current = outcome.kind === 'counted' || outcome.kind === 'held' ? null : captureToken();
    switch (outcome.kind) {
      case 'counted':
        haptic.success();
        return done();
      case 'held':
        return show({ title: 'Under review', body: 'Points are added if it checks out.', action: 'Done', onPress: done });
      case 'duplicate':
        return show({ title: 'Already logged', body: 'This receipt was already logged.', action: 'Rescan', onPress: rescan });
      case 'unverified':
        return show({ title: 'Couldn’t verify this receipt', body: UNREADABLE, action: 'Rescan', onPress: rescan });
      case 'error':
        return show({ title: 'Couldn’t send the receipt', body: outcome.message, action: 'Try again', onPress: send });
    }
  };

  const logIt = () => {
    if (!receipt || !quote) return;
    if (!isDemo) return void send();
    haptic.success();
    store.logReceipt(receipt, quote);
    syncReminder(reminder, true);
    router.dismissTo('/feed');
  };

  const dimmed = phase === 'confirm' || phase === 'sending' || phase === 'notice';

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

      {(phase === 'confirm' || phase === 'sending') && receipt && quote ? (
        <ConfirmSheet
          receipt={receipt}
          quote={quote}
          sending={phase === 'sending'}
          onRescan={rescan}
          onLog={logIt}
          bottomInset={insets.bottom}
        />
      ) : null}
      {phase === 'notice' && notice ? <NoticeSheet notice={notice} bottomInset={insets.bottom} /> : null}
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
  sending,
  onRescan,
  onLog,
  bottomInset,
}: {
  receipt: ParsedReceipt;
  quote: ReceiptQuote;
  sending: boolean;
  onRescan: () => void;
  onLog: () => void;
  bottomInset: number;
}) {
  const store = useGameplayStore();
  const y = useSlideUp();

  const passLine = useMemo(() => {
    if (quote.points === 0) return null;
    const me = store.profiles.find((p) => p.id === store.me.id);
    if (!me) return null;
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
        <Button label="Rescan" variant="soft" style={{ flex: 1 }} onPress={onRescan} disabled={sending} />
        <Button label={sending ? 'Sending' : 'Log it'} style={{ flex: 1 }} onPress={onLog} disabled={sending} />
      </View>
      <Text style={[type.bodySmall, styles.footnote]}>Photo deleted after 24 hours.</Text>
    </Animated.View>
  );
}

/** Couldn't read, held, already logged or not verified. Never says which check failed. */
function NoticeSheet({ notice, bottomInset }: { notice: Notice; bottomInset: number }) {
  const y = useSlideUp();
  return (
    <Animated.View style={[styles.sheet, { paddingBottom: bottomInset + space.lg, transform: [{ translateY: y }] }]}>
      <View style={styles.grabber} />
      <Text style={[type.display, { marginBottom: space.sm }]}>{notice.title}</Text>
      <Text style={[type.bodySmall, { marginBottom: space.xl }]}>{notice.body}</Text>
      <Button label={notice.action} onPress={notice.onPress} />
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
