import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { POLICY_SECTIONS, POLICY_TITLE, POLICY_UPDATED } from '@/lib/privacy';
import { colors, space } from '@/lib/theme';

/** The privacy policy, shown in the app. The same text is published for the Play Store (see docs/RELEASE.md). */
export default function PrivacyScreen() {
  return (
    <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
      <Text style={styles.title} accessibilityRole="header">
        {POLICY_TITLE}
      </Text>
      <Text style={styles.updated}>Updated {POLICY_UPDATED}</Text>

      {POLICY_SECTIONS.map((section) => (
        <View key={section.title} style={styles.section}>
          <Text style={styles.heading} accessibilityRole="header">
            {section.title}
          </Text>
          {section.body.map((line, i) =>
            line.startsWith('• ') ? (
              <View key={i} style={styles.bulletRow}>
                <Text style={styles.bullet}>•</Text>
                <Text style={styles.text}>{line.slice(2)}</Text>
              </View>
            ) : (
              <Text key={i} style={styles.text}>
                {line}
              </Text>
            ),
          )}
        </View>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: space.lg, gap: space.lg, paddingBottom: 48 },
  title: { color: colors.text, fontSize: 24, fontWeight: '800' },
  updated: { color: colors.muted, fontSize: 13, marginTop: -space.sm },
  section: { gap: space.sm },
  heading: { color: colors.accent, fontSize: 16, fontWeight: '800' },
  text: { color: colors.text, fontSize: 15, lineHeight: 22, flexShrink: 1 },
  bulletRow: { flexDirection: 'row', gap: space.sm, paddingRight: space.sm },
  bullet: { color: colors.muted, fontSize: 15, lineHeight: 22 },
});
