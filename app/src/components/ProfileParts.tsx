import { useState } from 'react';
import { Banknote, ChevronDown, Crown, CupSoda, Globe, Shield, Trophy } from '@/components/icons';
import { StyleSheet, Text, View } from 'react-native';
import type { Badge, BadgeId, Profile } from '@/data/types';
import { shortDate } from '@/lib/format';
import { colors, fonts, outline, radius, space, type } from '@/theme/tokens';
import { Sheet } from './Sheet';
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
        <StreakAvatar name={profile.firstName} tone={profile.avatarTone} size={104} streak={profile.streakDays} animate photo={profile.photo} />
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

// How to earn each badge, in full. The server decides who has them; this is only the explanation.
const badgeHowTo: Record<BadgeId, { short: string; earn: string; keep: string }> = {
  'big-spender': { short: '$30+ order', earn: 'Log one order that totals $30 or more.', keep: 'Yours for good once earned.' },
  'drive-thru-demon': {
    short: '#1 this week',
    earn: "Be #1 on your friends' board this week, with at least one friend on it. Weeks start Monday.",
    keep: "It moves when a friend passes you or a new week starts and you're not on top. Take #1 back to earn it again.",
  },
  'baja-blast-addict': { short: '5 Taco Bell in 7 days', earn: 'Log 5 Taco Bell runs within any 7 days.', keep: 'Yours for good once earned.' },
  'loyal-soldier': { short: '10 at one chain', earn: 'Log 10 runs at the same chain.', keep: 'Yours for good once earned.' },
  'the-tourist': { short: '10 chains', earn: 'Log runs at 10 different chains.', keep: 'Yours for good once earned.' },
  'heavyweight-champ': {
    short: '#1 everyone',
    earn: 'Be #1 on the Everyone board, all time. Only one player in the whole app holds it.',
    keep: 'When someone passes you, it goes to them.',
  },
};

// JetBrains Mono glyphs are 0.6em wide. Shrink a badge name until its longest word fits on one
// line, so narrow phones never split a word ("Heavyweigh / t").
const NAME_SIZE = 15;
function nameSize(name: string, cell: number | undefined) {
  if (!cell) return NAME_SIZE;
  const inner = cell - outline.borderWidth * 2 - space.xs * 2 - 2;
  const longest = Math.max(...name.split(' ').map((w) => w.length));
  return Math.min(NAME_SIZE, Math.floor((inner / (longest * 0.6)) * 10) / 10);
}

/** Badge tiles. Tapping one opens what it is and how to earn it, unless `details` is off (e.g. inside another sheet). */
export function BadgeGrid({ badges, details = true }: { badges: Badge[]; details?: boolean }) {
  const [w, setW] = useState(0);
  const [open, setOpen] = useState<Badge | null>(null);
  const cell = w > 0 ? (w - space.md * 2) / 3 : undefined;
  return (
    <>
    <View style={styles.grid} onLayout={(e) => setW(e.nativeEvent.layout.width)}>
      {badges.map((b) => {
        const IconCmp = badgeIcon[b.id];
        const earned = !!b.earnedAt;
        return (
          <Press
            key={b.id}
            style={[styles.badge, { width: cell }]}
            disabled={!details}
            onPress={() => setOpen(b)}
            accessibilityRole={details ? 'button' : undefined}
            accessibilityLabel={`${b.name}. ${earned ? 'Earned' : b.description}`}
            accessibilityHint={details ? 'Shows how to earn it' : undefined}
          >
            <View style={[styles.badgeIcon, { backgroundColor: earned ? colors.primary : colors.lockedBadge }]}>
              <IconCmp size={26} color={earned ? colors.onPrimary : colors.lockedIcon} strokeWidth={2} />
            </View>
            <Text style={[styles.badgeName, { fontSize: nameSize(b.name, cell), lineHeight: Math.round(nameSize(b.name, cell) * 1.27) }]}>
              {b.name}
            </Text>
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
              <Text style={styles.badgeMeta}>{badgeHowTo[b.id].short}</Text>
            )}
          </Press>
        );
      })}
    </View>
    {details ? <BadgeSheet badge={open} onClose={() => setOpen(null)} /> : null}
    </>
  );
}

function BadgeSheet({ badge, onClose }: { badge: Badge | null; onClose: () => void }) {
  // Keep the last badge while the sheet slides out.
  const [shown, setShown] = useState(badge);
  if (badge && badge !== shown) setShown(badge);
  const IconCmp = shown ? badgeIcon[shown.id] : null;
  const earned = !!shown?.earnedAt;
  const how = shown ? badgeHowTo[shown.id] : null;
  return (
    <Sheet visible={!!badge} onClose={onClose}>
      {shown && IconCmp && how ? (
        <View style={styles.sheetBody}>
          <View style={[styles.sheetIcon, { backgroundColor: earned ? colors.primary : colors.lockedBadge }]}>
            <IconCmp size={40} color={earned ? colors.onPrimary : colors.lockedIcon} strokeWidth={2} />
          </View>
          <Text style={[type.title, { textAlign: 'center' }]}>{shown.name}</Text>
          <Text style={[type.bodyStrong, { textAlign: 'center' }]}>
            {earned ? `Earned ${shortDate(shown.earnedAt!)}` : 'Not earned yet'}
          </Text>
          {!earned && shown.progress ? (
            <View style={styles.sheetProgress}>
              <ProgressBar value={shown.progress.current} total={shown.progress.total} />
              <Text style={styles.badgeMeta}>
                {shown.progress.unit === 'dollars'
                  ? `$${shown.progress.current} of $${shown.progress.total}`
                  : `${shown.progress.current} of ${shown.progress.total} ${shown.progress.unit}`}
              </Text>
            </View>
          ) : null}
          <Text style={[type.body, { textAlign: 'center' }]}>{how.earn}</Text>
          <Text style={[type.bodySmall, { textAlign: 'center' }]}>{how.keep}</Text>
        </View>
      ) : null}
    </Sheet>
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
    paddingHorizontal: space.xs,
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
  sheetBody: { alignItems: 'center', gap: space.md, paddingBottom: space.sm },
  sheetIcon: { width: 80, height: 80, borderRadius: 40, alignItems: 'center', justifyContent: 'center' },
  sheetProgress: { alignSelf: 'stretch', gap: 6, paddingHorizontal: space.xl },
});
