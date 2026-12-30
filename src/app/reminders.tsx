import { ScrollView, StyleSheet } from 'react-native';

import { RemindersSection } from '@/components/RemindersSection';
import { colors, space } from '@/lib/theme';

/** The workout reminder and the user's own reminders. Opened from the bell in the User tab. */
export default function RemindersScreen() {
  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
    >
      <RemindersSection />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  content: { padding: space.lg, paddingBottom: 40 },
});
