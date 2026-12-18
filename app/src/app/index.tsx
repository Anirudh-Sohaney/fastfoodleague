import { Redirect } from 'expo-router';
import { useGameplayStore } from '@/data/store';

export default function Index() {
  const { session } = useGameplayStore();
  return <Redirect href={session.signedIn ? '/feed' : '/welcome'} />;
}
