import { ScrollView, StyleSheet, Text } from 'react-native';

import { FadeInView } from '@/components/FadeInView';
import { HealthCard } from '@/components/HealthCard';
import { QuickStartCard } from '@/components/QuickStartCard';
import { healthDataPossible, useAppData } from '@/lib/app-data';
import { colors, space } from '@/lib/theme';

function greeting(): string {
  const h = new Date().getHours();
  return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
}

export default function HomeScreen() {
  const { healthStatus } = useAppData();
  const showHealth = healthDataPossible(healthStatus);

  return (
    <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
      <FadeInView>
        <Text style={styles.name} accessibilityRole="header">{greeting()}</Text>
      </FadeInView>

      <FadeInView delay={90}>
        <QuickStartCard />
      </FadeInView>

      {/* Nothing to show (and no explanation needed) when this device has no step data. */}
      {showHealth && (
        <FadeInView delay={180}>
          <HealthCard />
        </FadeInView>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: space.lg, gap: space.lg, paddingBottom: 40 },
  name: { color: colors.text, fontSize: 30, fontWeight: '800' },
});
