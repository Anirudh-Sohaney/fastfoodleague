import { Ban, Flag } from 'lucide-react-native';
import { useState } from 'react';
import { Text, View } from 'react-native';
import { useGameplayStore } from '@/data/store';
import { haptic } from '@/lib/haptics';
import { space, type } from '@/theme/tokens';
import { Sheet, SheetAction } from './Sheet';
import { Button } from './ui';

const REASONS = ['Fake receipt', 'Mean or harassing', 'Inappropriate name', 'Something else'];

/** Report and Block, reachable from every post and profile. */
export function ReportBlockSheet({
  userId,
  postId,
  onClose,
  onBlocked,
}: {
  userId: string | null;
  postId?: string;
  onClose: () => void;
  onBlocked?: () => void;
}) {
  const store = useGameplayStore();
  const [step, setStep] = useState<'menu' | 'report' | 'block' | 'done'>('menu');
  const person = userId ? store.profile(userId) : undefined;
  const name = person?.firstName ?? '';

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
            : step === 'done'
              ? 'Thanks for the report'
              : name
      }
    >
      {step === 'menu' && (
        <View>
          <SheetAction
            icon={Flag}
            label={postId ? 'Report post' : `Report ${name}`}
            onPress={() => setStep('report')}
          />
          <SheetAction icon={Ban} label={`Block ${name}`} destructive onPress={() => setStep('block')} />
        </View>
      )}
      {step === 'report' && (
        <View>
          {REASONS.map((r) => (
            <SheetAction
              key={r}
              icon={Flag}
              label={r}
              onPress={() => {
                if (userId) store.report(userId, postId);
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
            onPress={() => {
              if (userId) store.block(userId);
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
