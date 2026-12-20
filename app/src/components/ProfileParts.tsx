import { useState } from 'react';
import { Banknote, ChevronDown, Crown, CupSoda, Globe, Shield, Trophy } from '@/components/icons';
import { StyleSheet, Text, View } from 'react-native';
import type { Badge, BadgeId, Profile } from '@/data/types';
import { shortDate } from '@/lib/format';
import { colors, fonts, outline, radius, space, type } from '@/theme/tokens';
import { STICKER } from './Sticker';
import { StreakAvatar, StreakBadge } from './Streak';
import { Num, ProgressBar, Press, type Icon } from './ui';

export const badgeIcon: Record<BadgeId, Icon> = {
  'big-spender': Banknote,
  'drive-thru-demon': Crown,
  'baja-blast-addict': CupSoda,
  'loyal-soldier': Shield,
  'the-tourist': Globe,
  'heavyweight-champ': Trophy,
};

export function ProfileHeader({ profile, onTitlePress }: { profile: Profile; onTitlePress?: () => void }) {
  const chip = profile.title ? (
    <View style={styles.titleChip}>
      <Text style={styles.titleChipText}>{profile.title}</Text>
      {onTitlePress ? <ChevronDown size={16} color={colors.text} strokeWidth={2.5} /> : null}
    </View>
  ) : null;
  return (
    <View style={styles.header}>
      <View style={styles.avatarWrap}>
        <StreakAvatar name={profile.firstName} tone={profile.avatarTone} size={104} streak={profile.streakDays} animate />
      </View>
      {chip ? (
        onTitlePress ? (
          <Press
            onPress={onTitlePress}
            accessibilityLabel={`Title: ${profile.title}. Change title`}
            style={styles.chipPos}
          >
            {chip}
          </Press>
        ) : (
          <View style={styles.chipPos}>{chip}</View>
        )
      ) : null}
      <Text style={[type.display, { marginTop: profile.title ? space.md : space.lg }]}>{profile.firstName}</Text>
      <Text style={type.bodySmall}>@{profile.username}</Text>
      <View style={styles.streak}>
        <StreakBadge days={profile.streakDays} size="large" />
      </View>
    </View>
  );
}

/** One quiet row of stats instead of a grid of tinted tiles. */
export function StatStrip({
  items,
  footer,
}: {
  items: { value: string; label: string; accent?: boolean }[];
  footer?: string;
}) {
  return (
    <View style={styles.strip}>
      <View style={styles.stripRow}>
        {items.map((it, i) => (
          <View
            key={it.label}
            style={[styles.stripCell, i > 0 && styles.stripCellRule]}
            accessible
            accessibilityLabel={`${it.value} ${it.label}`}
          >
            <Text style={[styles.stripValue, it.accent && styles.stripAccent]}>{it.value}</Text>
            <Text style={type.bodySmall}>{it.label}</Text>
          </View>
        ))}
      </View>
      {footer ? <Text style={[type.bodySmall, styles.stripFooter]}>{footer}</Text> : null}
    </View>
  );
}

export function StatTile({
  value,
  label,
  tone = 'surface',
}: {
  value: string;
  label: string;
  tone?: 'surface' | 'highlight';
}) {
  return (
    <View
      style={[styles.tile, { backgroundColor: tone === 'highlight' ? colors.highlight : colors.surface }]}
      accessible
      accessibilityLabel={`${value} ${label}`}
    >
      <Num>{value}</Num>
      <Text style={[type.bodySmall, { color: tone === 'highlight' ? colors.text : colors.textMuted }]}>{label}</Text>
    </View>
  );
}

export function BadgeGrid({ badges }: { badges: Badge[] }) {
  const [w, setW] = useState(0);
  const cell = w > 0 ? (w - space.md * 2) / 3 : undefined;
  return (
    <View style={styles.grid} onLayout={(e) => setW(e.nativeEvent.layout.width)}>
      {badges.map((b) => {
        const IconCmp = badgeIcon[b.id];
        const earned = !!b.earnedAt;
        return (
          <View
            key={b.id}
            style={[styles.badge, { width: cell }]}
            accessible
            accessibilityLabel={`${b.name}. ${earned ? 'Earned' : b.description}`}
          >
            <View style={[styles.badgeIcon, { backgroundColor: earned ? colors.primary : colors.lockedBadge }]}>
              <IconCmp size={26} color={earned ? colors.onPrimary : colors.lockedIcon} strokeWidth={2} />
            </View>
            <Text style={styles.badgeName}>{b.name}</Text>
            {earned ? (
              <Text style={styles.badgeMeta} numberOfLines={1}>
                {shortDate(b.earnedAt!)}
              </Text>
            ) : b.progress ? (
              <View style={styles.badgeProgress}>
                <ProgressBar value={b.progress.current} total={b.progress.total} />
                <Text style={styles.badgeMeta} numberOfLines={1}>
                  {b.progress.current}/{b.progress.total}
                </Text>
              </View>
            ) : (
              <Text style={styles.badgeMeta}>Reach #1</Text>
            )}
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  strip: { backgroundColor: colors.surface, borderRadius: radius.card, overflow: 'hidden', ...outline },
  stripRow: { flexDirection: 'row' },
  stripCell: { flex: 1, paddingVertical: space.lg, paddingHorizontal: space.lg, gap: 2 },
  stripCellRule: { borderLeftWidth: 1, borderLeftColor: colors.divider },
  stripValue: {
    fontFamily: fonts.medium,
    fontSize: 26,
    lineHeight: 32,
    letterSpacing: -1,
    color: colors.text,
    fontVariant: ['tabular-nums'],
    alignSelf: 'flex-start',
  },
  stripAccent: { backgroundColor: colors.highlight, borderRadius: 8, paddingHorizontal: 6, overflow: 'hidden' },
  stripFooter: {
    borderTopWidth: 1,
    borderTopColor: colors.divider,
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
  },
  header: { alignItems: 'center', marginBottom: space.xxl },
  avatarWrap: { borderRadius: 999, padding: 6, backgroundColor: colors.surface },
  streak: { marginTop: space.sm },
  chipPos: { marginTop: -18 },
  titleChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: colors.highlight,
    borderRadius: radius.pill,
    paddingHorizontal: space.lg,
    paddingVertical: 7,
    borderWidth: STICKER.border,
    borderColor: colors.text,
  },
  titleChipText: { fontFamily: fonts.medium, fontSize: 15, color: colors.text },
  tile: { flex: 1, ...outline, borderRadius: radius.card, padding: space.lg, gap: 2, minHeight: 88, justifyContent: 'center' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: space.md },
  badge: {
    backgroundColor: colors.surface,
    ...outline,
    borderRadius: radius.card,
    paddingVertical: space.lg,
    paddingHorizontal: space.sm,
    alignItems: 'center',
    gap: space.sm,
  },
  badgeIcon: { width: 52, height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center' },
  badgeName: { fontFamily: fonts.medium, fontSize: 15, lineHeight: 19, color: colors.text, textAlign: 'center' },
  badgeMeta: {
    fontFamily: fonts.regular,
    fontSize: 12,
    color: colors.textMuted,
    textAlign: 'center',
    fontVariant: ['tabular-nums'],
  },
  badgeProgress: { alignSelf: 'stretch', gap: 6, paddingHorizontal: space.sm },
});
