import * as Clipboard from 'expo-clipboard';
import { router } from 'expo-router';
import { Check, Copy, Search, Share2, UserPlus, X } from '@/components/icons';
import { Fragment, useState } from 'react';
import { Share, StyleSheet, Text, View } from 'react-native';
import { Field } from './Field';
import { TornEdge } from './Receipt';
import { StackScreen } from './StackScreen';
import { Avatar, Button, Card, Divider, Press, SectionLabel } from './ui';
import { useGameplayStore } from '@/data/store';
import type { Profile } from '@/data/types';
import { haptic } from '@/lib/haptics';
import { usePlayerSearch } from '@/hooks/usePlayerSearch';
import { colors, fonts, radius, space, type } from '@/theme/tokens';

/**
 * Invite link plus username search. Also the first screen a new account sees
 * (`onboarding`): no back button, and Done / Skip for now leads to the feed.
 */
export function AddFriends({ onboarding = false }: { onboarding?: boolean }) {
  const store = useGameplayStore();
  const [q, setQ] = useState('');
  const [copied, setCopied] = useState(false);
  // Everyone gets the same link: the website. Friends find you in the app by username.
  const link = 'fastfoodleague.live';

  const query = q.trim().toLowerCase().replace(/^@/, '');
  const search = usePlayerSearch(query);
  const results = !store.isDemo ? search.players : query
    ? [...store.strangers, ...store.friends].filter(
        (p) => p.username.includes(query) || p.firstName.toLowerCase().includes(query),
      )
    : store.strangers.filter((p) => !store.incomingRequests.some((r) => r.id === p.id));

  const share = async () => {
    const r = await Share.share({ message: `Join my Fast Food League. https://${link}\nAdd me: @${store.me.username}` });
    if (r.action === Share.sharedAction) store.markInviteSent();
  };
  const copy = async () => {
    await Clipboard.setStringAsync(`https://${link}`);
    store.markInviteSent();
    haptic.success();
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  };

  return (
    <StackScreen
      title={onboarding ? 'Bring your crew' : 'Add friends'}
      back={!onboarding}
      footer={
        onboarding ? (
          <Button
            label={store.invitesSent > 0 || store.sentRequests.length > 0 ? 'Done' : 'Skip for now'}
            variant={store.invitesSent > 0 || store.sentRequests.length > 0 ? 'primary' : 'soft'}
            onPress={store.finishOnboarding}
          />
        ) : undefined
      }
    >
      {onboarding ? (
        <Text style={[type.body, styles.intro]}>
          The Hall of Shame is just you and your friends. Send them your link. Until they join, you’re ranked
          against everyone on the app.
        </Text>
      ) : null}
      <View style={styles.invite}>
        <View style={styles.inviteBody}>
          <Text style={styles.link} selectable numberOfLines={1} ellipsizeMode="middle">
            {link}
          </Text>
          <View style={styles.inviteActions}>
            <Press
              onPress={share}
              style={[styles.inviteBtn, { backgroundColor: colors.primary }]}
              accessibilityLabel="Share invite link"
            >
              <Share2 size={18} color={colors.onPrimary} strokeWidth={2.25} />
              <Text style={[styles.inviteBtnText, { color: colors.onPrimary }]}>Share</Text>
            </Press>
            <Press
              onPress={copy}
              style={[styles.inviteBtn, { backgroundColor: colors.divider }]}
              accessibilityLabel="Copy invite link"
            >
              {copied ? (
                <Check size={18} color={colors.text} strokeWidth={2.5} />
              ) : (
                <Copy size={18} color={colors.text} strokeWidth={2.25} />
              )}
              <Text style={styles.inviteBtnText}>{copied ? 'Copied' : 'Copy'}</Text>
            </Press>
          </View>
        </View>
        <TornEdge color={colors.surface} />
      </View>

      <View style={{ marginTop: space.xxl }}>
        <Field
          label="Find by username"
          hideLabel
          value={q}
          onChangeText={setQ}
          autoCapitalize="none"
          autoCorrect={false}
          placeholder="Search @username"
          returnKeyType="search"
          trailing={<Search size={20} color={colors.textMuted} strokeWidth={2} />}
        />
      </View>

      {store.incomingRequests.length > 0 && !query ? (
        <>
          <SectionLabel>Requests</SectionLabel>
          <Card>
            {store.incomingRequests.map((p, i) => (
              <Fragment key={p.id}>
                {i > 0 ? <Divider inset={72} /> : null}
                <View style={styles.row}>
                  <Avatar name={p.firstName} tone={p.avatarTone} size={44} />
                  <View style={{ flex: 1 }}>
                    <Text style={[type.bodyStrong, { fontFamily: fonts.medium }]}>{p.firstName}</Text>
                    <Text style={type.bodySmall} numberOfLines={1}>
                      @{p.username}
                    </Text>
                  </View>
                  <Press
                    onPress={() => store.respondToFriend(p.id, false)}
                    accessibilityLabel={`Ignore ${p.firstName}`}
                    style={styles.ignore}
                  >
                    <X size={18} color={colors.text} strokeWidth={2.5} />
                  </Press>
                  <Press
                    onPress={() => {
                      haptic.success();
                      store.respondToFriend(p.id, true);
                    }}
                    accessibilityLabel={`Accept ${p.firstName}`}
                    style={[styles.add, { backgroundColor: colors.win }]}
                  >
                    <Text style={styles.addText}>Accept</Text>
                  </Press>
                </View>
              </Fragment>
            ))}
          </Card>
        </>
      ) : null}

      <SectionLabel>{query || !store.isDemo ? 'Results' : 'People you may know'}</SectionLabel>
      {results.length === 0 ? (
        <Text style={type.bodySmall}>{search.error ?? (search.loading ? 'Searching…' : !store.isDemo && query.length<2 ? 'Enter at least two characters of a username.' : 'No one goes by that. Send them your link.')}</Text>
      ) : (
        <Card>
          {results.map((p, i) => (
            <Fragment key={p.id}>
              {i > 0 ? <Divider inset={72} /> : null}
              <PersonRow
                person={p}
                state={
                  store.friends.some((f) => f.id === p.id)
                    ? 'friends'
                    : store.sentRequests.includes(p.id)
                      ? 'sent'
                      : 'none'
                }
                onAdd={() => store.sendFriendRequest(p.id)}
              />
            </Fragment>
          ))}
        </Card>
      )}
    </StackScreen>
  );
}

function PersonRow({
  person,
  state,
  onAdd,
}: {
  person: Profile;
  state: 'none' | 'sent' | 'friends';
  onAdd: () => void;
}) {
  const isFriend = state === 'friends';
  const who = (
    <>
      <Avatar name={person.firstName} tone={person.avatarTone} size={44} />
      <View style={{ flex: 1 }}>
        <Text style={[type.bodyStrong, { fontFamily: fonts.medium }]}>{person.firstName}</Text>
        <Text style={type.bodySmall} numberOfLines={1}>
          @{person.username}
        </Text>
      </View>
    </>
  );
  if (isFriend) {
    return (
      <Press
        scaleTo={0.99}
        onPress={() => router.push({ pathname: '/friend/[id]', params: { id: person.id } })}
        style={styles.row}
      >
        {who}
        <Text style={type.bodySmall}>Friends</Text>
      </Press>
    );
  }
  return (
    <View style={styles.row}>
      {who}
      <Press
        onPress={onAdd}
        disabled={state === 'sent'}
        accessibilityLabel={state === 'sent' ? `Request sent to ${person.firstName}` : `Add ${person.firstName}`}
        style={[styles.add, state === 'sent' && { backgroundColor: colors.win }]}
      >
        {state === 'sent' ? (
          <Check size={18} color={colors.text} strokeWidth={2.5} />
        ) : (
          <UserPlus size={18} color={colors.text} strokeWidth={2.25} />
        )}
        <Text style={styles.addText}>{state === 'sent' ? 'Sent' : 'Add'}</Text>
      </Press>
    </View>
  );
}

const styles = StyleSheet.create({
  intro: { marginBottom: space.xl },
  invite: {},
  inviteBody: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: radius.card,
    borderTopRightRadius: radius.card,
    padding: space.xl,
    gap: space.sm,
  },
  link: { fontFamily: fonts.receipt, fontSize: 16, color: colors.text, letterSpacing: 0.5 },
  inviteActions: { flexDirection: 'row', gap: space.md, marginTop: space.md },
  inviteBtn: {
    flex: 1,
    flexDirection: 'row',
    gap: space.sm,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 48,
    borderRadius: radius.button + 4,
  },
  inviteBtnText: { fontFamily: fonts.medium, fontSize: 16, color: colors.text },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md + 2,
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
    minHeight: 68,
    backgroundColor: colors.surface,
  },
  add: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: colors.divider,
    borderRadius: radius.pill,
    paddingHorizontal: space.lg,
    minHeight: 40,
  },
  addText: { fontFamily: fonts.medium, fontSize: 15, color: colors.text },
  ignore: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.divider,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
