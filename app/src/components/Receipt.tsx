import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import type { ParsedReceipt } from '@/data/types';
import { money, shortDate, time } from '@/lib/format';
import { colors, fonts, space, type } from '@/theme/tokens';

/** Torn bottom edge for anything printed on a receipt. */
export function TornEdge({ color, tooth = 10 }: { color: string; tooth?: number }) {
  const [w, setW] = useState(0);
  const n = Math.max(1, Math.round(w / (tooth * 2)));
  const step = w / n;
  let d = `M0 0 L${w} 0 `;
  for (let i = n; i > 0; i--) {
    const x = i * step;
    d += `L${x - step / 2} ${tooth} L${x - step} 0 `;
  }
  d += 'Z';
  return (
    <View onLayout={(e) => setW(e.nativeEvent.layout.width)} style={{ height: tooth }}>
      {w > 0 ? (
        <Svg width={w} height={tooth}>
          <Path d={d} fill={color} />
        </Svg>
      ) : null}
    </View>
  );
}

/** The parsed receipt as it appears on the confirm sheet. */
export function ReceiptCard({ receipt }: { receipt: ParsedReceipt }) {
  return (
    <View
      accessible
      accessibilityLabel={`${receipt.chain}, ${money(receipt.totalCents)}, ${time(receipt.purchasedAt)}`}
    >
      <View style={styles.paper}>
        <Text style={styles.head}>
          {receipt.chain.toUpperCase()}{receipt.storeNumber ? ` #${receipt.storeNumber}` : ''}
        </Text>
        <View style={styles.between}>
          <Text style={type.receiptSmall}>
            {shortDate(receipt.purchasedAt)} · {time(receipt.purchasedAt)}
          </Text>
          {receipt.orderNumber ? <Text style={type.receiptSmall}>Order #{receipt.orderNumber}</Text> : null}
        </View>
        <View style={styles.rule} />
        <View style={styles.between}>
          <Text style={styles.total}>TOTAL</Text>
          <Text style={styles.total}>{money(receipt.totalCents)}</Text>
        </View>
      </View>
      <TornEdge color={colors.surface} />
    </View>
  );
}

/** The slightly crooked receipt shown in the camera frame when no live camera is available. */
export function PaperReceipt({ receipt, dim }: { receipt: ParsedReceipt; dim?: boolean }) {
  const d = new Date(receipt.purchasedAt);
  const stamp = `${String(d.getMonth() + 1).padStart(2, '0')}/${String(d.getDate()).padStart(2, '0')}/${String(d.getFullYear()).slice(2)}  ${time(receipt.purchasedAt).padStart(8, '0')}`;
  const ink = dim ? colors.lockedIcon : colors.text;
  return (
    <View style={[styles.paperReceipt, dim && { backgroundColor: colors.receiptPaperDim }]}>
      <Text style={[styles.pHead, { color: ink }]}>
        {receipt.chain.toUpperCase()}{receipt.storeNumber ? ` #${receipt.storeNumber}` : ''}
      </Text>
      <Text style={[styles.pLine, { color: ink, textAlign: 'center' }]}>{stamp}</Text>
      <View style={styles.pRule} />
      {receipt.lines.map((l) => (
        <View key={l.label} style={styles.between}>
          <Text style={[styles.pLine, { color: ink }]}>{l.label}</Text>
          <Text style={[styles.pLine, { color: ink }]}>{l.amount}</Text>
        </View>
      ))}
      <View style={styles.pRule} />
      <View style={styles.between}>
        <Text style={[styles.pLine, { color: ink }]}>TAX</Text>
        <Text style={[styles.pLine, { color: ink }]}>0.80</Text>
      </View>
      <View style={styles.between}>
        <Text style={[styles.pTotal, { color: ink }]}>TOTAL</Text>
        <Text style={[styles.pTotal, { color: ink }]}>{(receipt.totalCents / 100).toFixed(2)}</Text>
      </View>
      <View style={{ flex: 1 }} />
      {receipt.orderNumber ? (
        <Text style={[styles.pLine, { color: ink, textAlign: 'center' }]}>ORDER #{receipt.orderNumber}</Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  paper: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    paddingHorizontal: space.xl,
    paddingTop: space.xl,
    paddingBottom: space.lg,
    gap: space.sm,
  },
  head: { fontFamily: fonts.receipt, fontSize: 20, lineHeight: 26, color: colors.text, letterSpacing: 1 },
  between: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: space.md },
  rule: { borderBottomWidth: 2, borderStyle: 'dashed', borderColor: colors.receiptRule, marginVertical: space.sm },
  total: { fontFamily: fonts.receipt, fontSize: 20, color: colors.text, letterSpacing: 1 },
  paperReceipt: {
    width: 250,
    height: 470,
    backgroundColor: colors.receiptPaper,
    borderRadius: 4,
    padding: space.lg,
    gap: 6,
    transform: [{ rotate: '-2deg' }],
  },
  pHead: { fontFamily: fonts.receipt, fontSize: 16, textAlign: 'center', letterSpacing: 1, marginBottom: 2 },
  pLine: { fontFamily: fonts.receiptRegular, fontSize: 13, letterSpacing: 0.5 },
  pRule: { borderBottomWidth: 1, borderStyle: 'dashed', borderColor: colors.receiptInkRule, marginVertical: 6 },
  pTotal: { fontFamily: fonts.receipt, fontSize: 15, letterSpacing: 0.5 },
});
