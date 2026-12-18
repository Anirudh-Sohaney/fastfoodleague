import { router } from 'expo-router';
import { ChevronLeft, X } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, space, type } from '@/theme/tokens';
import { IconButton } from './ui';

/**
 * Pushed screen: back button, big title, scrolling body and an optional footer
 * pinned above the keyboard.
 */
export function StackScreen({
  title,
  children,
  footer,
  right,
  close,
  onBack,
  back = true,
}: {
  title?: string;
  children: ReactNode;
  footer?: ReactNode;
  right?: ReactNode;
  close?: boolean;
  onBack?: () => void;
  back?: boolean;
}) {
  const insets = useSafeAreaInsets();
  return (
    <KeyboardAvoidingView style={styles.root} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <View style={[styles.bar, { paddingTop: insets.top + space.sm }]}>
        {back ? (
          <IconButton
            icon={close ? X : ChevronLeft}
            label={close ? 'Close' : 'Back'}
            onPress={onBack ?? (() => (router.canGoBack() ? router.back() : router.replace('/')))}
          />
        ) : (
          <View style={{ width: 48 }} />
        )}
        {right ?? <View style={{ width: 48 }} />}
      </View>
      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: footer ? space.lg : insets.bottom + space.xxl }]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {title ? (
          <Text accessibilityRole="header" style={styles.title}>
            {title}
          </Text>
        ) : null}
        {children}
      </ScrollView>
      {footer ? <View style={[styles.footer, { paddingBottom: insets.bottom + space.lg }]}>{footer}</View> : null}
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  bar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: space.screen - 4,
    paddingBottom: space.sm,
  },
  content: { paddingHorizontal: space.screen, paddingTop: space.sm },
  title: { ...type.display, fontSize: 32, lineHeight: 38, marginBottom: space.xl },
  footer: { paddingHorizontal: space.screen, paddingTop: space.md, gap: space.md, backgroundColor: colors.bg },
});
