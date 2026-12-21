import { Ban, Flag, UserMinus } from '@/components/icons';
import { useState } from 'react';
import { Text, View } from 'react-native';
import { useGameplayStore } from '@/data/store';
import { haptic } from '@/lib/haptics';
import { space, type } from '@/theme/tokens';
import { Sheet, SheetAction } from './Sheet';
import { Button } from './ui';

const REASONS = ['Fake receipt', 'Mean or harassing', 'Inappropriate name', 'Something else'];

/** Report and Block, reachable from every post, profile and chat message. */
export function ReportBlockSheet({
  userId,
  postId,
  messageId,
  onClose,
  onBlocked,
  onRemoved,
}: {
  userId: string | null;
  postId?: string;
  /** A chat message from this user: the report keeps a copy of it. */
  messageId?: string;
  onClose: () => void;
  onBlocked?: () => void;
  /** Friend profiles pass this to offer Remove friend. */
  onRemoved?: () => void;
}) {
  const store = useGameplayStore();
  const [step, setStep] = useState<'menu' | 'report' | 'block' | 'remove' | 'done'>('menu');
  const person = userId ? store.profile(userId) : undefined;
  // Strangers only ever see a username, never a first name.
  const name = person ? store.nameOf(person) : '';
  const isFriend = !!userId && store.friends.some((f) => f.id === userId);

  const close = () => {
    onClose();
    setTimeout(() => setStep('menu'), 250);
  };

  return (
    <Sheet
      visible={!!userId}
      onClose={close}
      title={
        step === 'report'
          ? 'What’s wrong?'
          : step === 'block'
            ? `Block ${name}?`
            : step === 'remove'
              ? `Remove ${name}?`
            : step === 'done'
              ? 'Thanks for the report'
              : name
      }
    >
      {step === 'menu' && (
        <View>
          <SheetAction
            icon={Flag}
            label={messageId ? 'Report message' : postId ? 'Report post' : `Report ${name}`}
            onPress={() => setStep('report')}
          />
          {onRemoved && isFriend ? (
            <SheetAction icon={UserMinus} label="Remove friend" onPress={() => setStep('remove')} />
          ) : null}
          <SheetAction icon={Ban} label={`Block ${name}`} destructive onPress={() => setStep('block')} />
        </View>
      )}
      {step === 'remove' && (
        <View style={{ gap: space.lg }}>
          <Text style={type.bodySmall}>
            You’ll leave each other’s feed and Hall of Shame. They won’t be told, and you can add each other again later.
          </Text>
          <Button
            label="Remove friend"
            onPress={async () => {
              if (userId && await store.removeFriend(userId) === false) return;
              haptic.warn();
              close();
              onRemoved?.();
            }}
          />
          <Button label="Cancel" variant="soft" onPress={close} />
        </View>
      )}
      {step === 'report' && (
        <View>
          {REASONS.map((r) => (
            <SheetAction
              key={r}
              icon={Flag}
              label={r}
              onPress={async () => {
                if (userId && await store.report(userId, postId, r, messageId) === false) return;
                haptic.success();
                setStep('done');
              }}
            />
          ))}
        </View>
      )}
      {step === 'block' && (
        <View style={{ gap: space.lg }}>
          <Text style={type.bodySmall}>
            You’ll disappear from each other’s feed, board and rivals. They won’t be told.
          </Text>
          <Button
            label="Block"
            onPress={async () => {
              if (userId && await store.block(userId) === false) return;
              haptic.warn();
              close();
              onBlocked?.();
            }}
          />
          <Button label="Cancel" variant="soft" onPress={close} />
        </View>
      )}
      {step === 'done' && (
        <View style={{ gap: space.lg }}>
          <Text style={type.bodySmall}>We’ll take a look. Want to stop seeing {name} too?</Text>
          <Button label={`Block ${name}`} variant="soft" onPress={() => setStep('block')} />
          <Button label="Done" variant="ink" onPress={close} />
        </View>
      )}
    </Sheet>
  );
}
