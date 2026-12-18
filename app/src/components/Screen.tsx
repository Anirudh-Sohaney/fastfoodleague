import type { ReactNode } from 'react';
import { ScrollView, StyleSheet, View, type ScrollViewProps } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, space } from '@/theme/tokens';

/** Floating tab bar size. Screens scroll underneath it, so they pad by `useTabClearance()`. */
export const TAB_BAR = { height: 72 } as const;

/** Distance from the screen bottom to the floating tab bar. */
export const tabBarBottom = (insetBottom: number) => Math.max(insetBottom - 8, space.md);

/** Height covered by the floating tab bar, from the screen bottom to its top edge. */
export function useTabClearance() {
  const insets = useSafeAreaInsets();
  return tabBarBottom(insets.bottom) + TAB_BAR.height;
}

/** Scrollable tab screen: cream ground, 20 side padding, clears the tab bar. */
export function Screen({
  children,
  footerSpace = 0,
  tabs = true,
  ...rest
}: { children: ReactNode; footerSpace?: number; tabs?: boolean } & ScrollViewProps) {
  const insets = useSafeAreaInsets();
  const clearance = useTabClearance();
  // Tab scenes run under the floating tab bar; pad past it.
  const bottom = (tabs ? clearance : insets.bottom) + space.xxl + footerSpace;
  return (
    <View style={styles.root}>
      <ScrollView
        contentContainerStyle={[styles.content, { paddingTop: insets.top + space.lg, paddingBottom: bottom }]}
        showsVerticalScrollIndicator={false}
        {...rest}
      >
        {children}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  content: { paddingHorizontal: space.screen },
});
