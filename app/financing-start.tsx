import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useAppData } from '@/context/AppDataContext';
import { AppShell } from '@/components/AppShell';
import { Card } from '@/components/Card';
import { PrimaryButton } from '@/components/PrimaryButton';
import { Body, Caption, Eyebrow, H2, H3 } from '@/components/Typography';
import { colors, radius, shadow, spacing } from '@/constants/theme';

export type FinancingIntent =
  | 'input_credit'
  | 'insurance'
  | 'loan'
  | 'savings'
  | 'any';

type IntentOption = {
  key: FinancingIntent;
  icon: React.ComponentProps<typeof Ionicons>['name'];
  titleEn: string;
  titleSw: string;
  bodyEn: string;
  bodySw: string;
  accent: string;
  bg: string;
};

const OPTIONS: IntentOption[] = [
  {
    key: 'input_credit',
    icon: 'leaf-outline',
    titleEn: 'Inputs on credit',
    titleSw: 'Pembejeo kwa mkopo',
    bodyEn: 'Seeds, fertiliser, or spray now — pay after harvest.',
    bodySw: 'Mbegu, mbolea, au dawa sasa — lipa baada ya mavuno.',
    accent: '#2E7D32',
    bg: '#F0F7EC',
  },
  {
    key: 'insurance',
    icon: 'shield-checkmark-outline',
    titleEn: 'Crop or livestock insurance',
    titleSw: 'Bima ya mazao au mifugo',
    bodyEn: 'Cover against drought, flood, or disease losses.',
    bodySw: 'Hifadhi dhidi ya ukame, mafuriko, au magonjwa.',
    accent: '#1565C0',
    bg: '#E8F0FD',
  },
  {
    key: 'loan',
    icon: 'cash-outline',
    titleEn: 'Farm loan',
    titleSw: 'Mkopo wa shamba',
    bodyEn: 'Working capital or long-term investment for your farm.',
    bodySw: 'Mtaji wa kufanyia kazi au uwekezaji wa muda mrefu.',
    accent: colors.brandDark,
    bg: colors.brandSoft,
  },
  {
    key: 'savings',
    icon: 'wallet-outline',
    titleEn: 'Savings group or SACCO',
    titleSw: 'Kikundi cha akiba au SACCO',
    bodyEn: 'Join a group that saves together and lends to members.',
    bodySw: 'Jiunge na kikundi kinachoakiba pamoja na kukopa wanachama.',
    accent: '#6A1B9A',
    bg: '#F5EEF8',
  },
  {
    key: 'any',
    icon: 'search-outline',
    titleEn: 'Just exploring',
    titleSw: 'Nataka kuona chaguzi',
    bodyEn: 'Show me everything matched to my farm profile.',
    bodySw: 'Nionyeshe kila kitu kilichofanana na shamba langu.',
    accent: colors.muted,
    bg: colors.surfaceAlt,
  },
];

export default function FinancingStartScreen() {
  const { settings, passport, farms, enterprises } = useAppData();
  const sw = settings.language === 'sw';
  const [selected, setSelected] = useState<FinancingIntent | null>(null);

  const profileStrong = farms.length > 0 && enterprises.length > 0 && (passport?.hasNationalId ?? false);

  function proceed() {
    router.push({ pathname: '/financing', params: { intent: selected ?? 'any' } });
  }

  return (
    <AppShell scroll={false}>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scroll}>
        <Eyebrow>{sw ? 'Fursa za fedha' : 'Financial opportunities'}</Eyebrow>
        <H2 style={{ marginTop: spacing.sm }}>
          {sw ? 'Unatafuta nini?' : 'What are you looking for?'}
        </H2>
        <Body style={styles.lead}>
          {sw
            ? 'Chagua mada unayotaka kuchunguza. Bidhaa zinazofaa kwa shamba lako zitaonyeshwa.'
            : 'Pick what you want to explore. Products matched to your farm profile will be shown.'}
        </Body>

        {/* Profile status nudge */}
        {!profileStrong ? (
          <Card style={styles.nudgeCard}>
            <View style={styles.infoRow}>
              <Ionicons name="information-circle-outline" size={16} color={colors.warmInk} style={{ marginTop: 1 }} />
              <Caption style={styles.nudgeText}>
                {sw
                  ? 'Wasifu wako bado unakua. Rekodi zaidi zinasaidia taasisi kukukadiria vizuri zaidi.'
                  : 'Your profile is still building. More records help institutions assess you better.'}
              </Caption>
            </View>
          </Card>
        ) : null}

        {/* Intent options */}
        <Caption style={styles.sectionLabel}>
          {sw ? 'Chagua mada' : 'Choose a focus'}
        </Caption>
        <View style={styles.optionList}>
          {OPTIONS.map((opt) => {
            const active = selected === opt.key;
            return (
              <Pressable
                key={opt.key}
                style={[
                  styles.optionCard,
                  { borderColor: active ? opt.accent : colors.line },
                  active && { backgroundColor: opt.bg },
                ]}
                onPress={() => setSelected(opt.key)}
                accessibilityRole="radio"
                accessibilityState={{ checked: active }}
                accessibilityLabel={sw ? opt.titleSw : opt.titleEn}
              >
                <View style={[styles.optionIconWrap, { backgroundColor: active ? opt.accent + '1A' : colors.surfaceAlt }]}>
                  <Ionicons name={opt.icon} size={22} color={active ? opt.accent : colors.muted} />
                </View>
                <View style={{ flex: 1 }}>
                  <H3 style={[styles.optionTitle, active && { color: opt.accent }]}>
                    {sw ? opt.titleSw : opt.titleEn}
                  </H3>
                  <Caption style={{ color: colors.muted }}>
                    {sw ? opt.bodySw : opt.bodyEn}
                  </Caption>
                </View>
                {active
                  ? <Ionicons name="checkmark-circle" size={22} color={opt.accent} />
                  : <View style={styles.radioCircle} />}
              </Pressable>
            );
          })}
        </View>

        {/* Disclaimer */}
        <Card style={styles.disclaimerCard}>
          <View style={styles.infoRow}>
            <Ionicons name="shield-outline" size={14} color={colors.muted} style={{ marginTop: 1 }} />
            <Caption style={styles.disclaimerText}>
              {sw
                ? 'MkulimaScore haikopi au kufadhili moja kwa moja. Tunaonyesha bidhaa kutoka kwa taasisi washirika. Kila taasisi hufanya uamuzi wake.'
                : 'MkulimaScore does not lend or fund directly. We surface products from partner institutions. Each institution makes its own decision.'}
            </Caption>
          </View>
        </Card>

        <View style={{ marginTop: spacing.xl }}>
          <PrimaryButton
            label={sw ? 'Endelea' : 'See matching products'}
            disabled={!selected}
            onPress={proceed}
          />
        </View>
      </ScrollView>
    </AppShell>
  );
}

const styles = StyleSheet.create({
  scroll: { paddingBottom: spacing.xl * 3 },
  lead: { color: colors.muted, marginTop: spacing.sm, marginBottom: spacing.lg },

  nudgeCard: { backgroundColor: colors.warningSoft, marginBottom: spacing.lg },
  infoRow: { flexDirection: 'row', gap: spacing.sm, alignItems: 'flex-start' },
  nudgeText: { flex: 1, color: colors.warmInk },

  sectionLabel: {
    textTransform: 'uppercase',
    letterSpacing: 0.6,
    fontSize: 10,
    fontWeight: '800',
    color: colors.muted,
    marginBottom: spacing.sm,
  },

  optionList: { gap: spacing.sm },
  optionCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: colors.surface,
    borderRadius: radius.xl,
    borderWidth: 1.5,
    padding: spacing.md,
    ...shadow.card,
  },
  optionIconWrap: {
    width: 48,
    height: 48,
    borderRadius: radius.lg,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  optionTitle: { marginBottom: 2 },
  radioCircle: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 2,
    borderColor: colors.line,
    flexShrink: 0,
  },

  disclaimerCard: { marginTop: spacing.xl, backgroundColor: colors.surfaceAlt },
  disclaimerText: { flex: 1, color: colors.muted },
});
