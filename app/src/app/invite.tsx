import { Redirect } from 'expo-router';
import { AddFriends } from '@/components/AddFriends';
import { useGameplayStore } from '@/data/store';

/** First screen after sign-up: invite friends, then on to the feed. */
export default function Invite() {
  const { session } = useGameplayStore();
  // Leaving onboarding flips this flag; the redirect follows the state, so the tabs
  // never see a half-finished sign-up and bounce back here.
  if (session.onboarded) return <Redirect href="/feed" />;
  return <AddFriends onboarding />;
}
