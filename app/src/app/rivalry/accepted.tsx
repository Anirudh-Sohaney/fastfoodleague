import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useRef } from 'react';
import { Versus } from '@/components/Versus';
import { rivalryRecords } from '@/data/rivalryRecords';
import { rivalryLength } from '@/data/rules';
import { useGameplayStore } from '@/data/store';

/**
 * Accepting a challenge on Rivals plays the same Versus cutscene as sending one, then
 * returns to Rivals, where the new rivalry is live. Pushed only after the accept succeeded.
 */
export default function AcceptedRivalry() {
  const { rival: rivalId, days } = useLocalSearchParams<{ rival: string; days: string }>();
  const store = useGameplayStore();
  const left = useRef(false);
  const leave = useCallback(() => {
    if (left.current) return;
    left.current = true;
    if (router.canGoBack()) router.back();
    else router.replace('/rivals');
  }, []);

  const rival = store.profile(rivalId);
  if (!rival) return null;
  const name = store.nameOf(rival);
  const computed = store.isDemo ? rivalryRecords(store.rivalries, rival.id, store.me.id) : null;
  const me = store.records?.[store.me.id] ?? computed?.me ?? { wins: 0, losses: 0 };
  const them = store.records?.[rival.id] ?? computed?.rival ?? { wins: 0, losses: 0 };
  return (
    <Versus
      me={{ profile: store.me, name: store.me.firstName, label: 'You', ...me }}
      rival={{ profile: rival, name, label: name, ...them }}
      terms={`${rivalryLength(Number(days) || 3)} · The clock starts now`}
      onBack={leave}
      onDone={leave}
    />
  );
}
