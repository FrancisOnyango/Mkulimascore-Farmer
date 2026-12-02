import React, { useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useAppData } from '@/context/AppDataContext';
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

  const profileStrong = (farms.length > 0 && enterprises.length > 0 && (passport?.hasNationalId ?? false));

  function proceed() {
    router.push({
      pathname: '/financing',
      params: { intent: selected ?? 'any' },
    });
  }

  return (
    <View style={styles.root}>
      {/* Top bar */}
      <View style={styles.topBar}>
        <Pressable
          onPress={() => router.back()}
          style={styles.backBtn}
          accessibilityRole="button"
          accessibilityLabel={sw ? 'Rudi' : 'Go back'}
        >
          <Ionicons name="chevron-back" size={22} color={colors.brandDark} />
        </Pressable>
        <Text style={styles.topBarTitle}>
          {sw ? 'Unatafuta nini?' : 'What are you looking for?'}
        </Text>
        <View style={{ width: 44 }} />
      </View>

      <ScrollView style={styles.scroll} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <Text style={styles.lead}>
          {sw
            ? 'Chagua mada unayotaka kuchunguza. Bidhaa zinazofaa kwa shamba lako zitaonyeshwa.'
            : 'Pick what you want to explore. Products matched to your farm profile will be shown.'}
        </Text>

        {/* Profile status nudge */}
        {!profileStrong ? (
          <View style={styles.nudge}>
            <Ionicons name="information-circle-outline" size={15} color={colors.warmInk} style={{ marginTop: 1 }} />
            <Text style={styles.nudgeText}>
              {sw
                ? 'Wasifu wako bado unakua. Rekodi zaidi zinasaidia taasisi kukukadiria vizuri zaidi.'
                : 'Your profile is still building. More records help institutions assess you better.'}
            </Text>
          </View>
        ) : null}

        {/* Intent options */}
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
                  <Text style={[styles.optionTitle, active && { color: opt.accent }]}>
                    {sw ? opt.titleSw : opt.titleEn}
                  </Text>
                  <Text style={styles.optionBody}>
                    {sw ? opt.bodySw : opt.bodyEn}
                  </Text>
                </View>
                {active ? (
                  <Ionicons name="checkmark-circle" size={22} color={opt.accent} />
                ) : (
                  <View style={styles.radioCircle} />
                )}
              </Pressable>
            );
          })}
        </View>

        {/* Disclaimer */}
        <View style={styles.disclaimer}>
          <Ionicons name="shield-outline" size={14} color={colors.muted} style={{ marginTop: 1 }} />
          <Text style={styles.disclaimerText}>
            {sw
              ? 'MkulimaScore haikopi au kufadhili moja kwa moja. Tunaonyesha bidhaa kutoka kwa taasisi washirika. Kila taasisi hufanya uamuzi wake.'
              : 'MkulimaScore does not lend or fund directly. We surface products from partner institutions. Each institution makes its own decision.'}
          </Text>
        </View>

        {/* CTA */}
        <Pressable
          style={[styles.continueBtn, !selected && styles.continueBtnDisabled]}
          onPress={proceed}
          disabled={!selected}
          accessibilityRole="button"
          accessibilityLabel={sw ? 'Endelea' : 'See matching products'}
        >
          <Text style={styles.continueBtnText}>
            {sw ? 'Endelea' : 'See matching products'}
          </Text>
          <Ionicons name="arrow-forward" size={18} color="#fff" />
        </Pressable>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.surface },

  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.md,
    paddingTop: spacing.lg,
    paddingBottom: spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.line,
  },
  backBtn: {
    width: 44, height: 44, borderRadius: 22,
    backgroundColor: colors.surfaceAlt,
    alignItems: 'center', justifyContent: 'center',
  },
  topBarTitle: {
    flex: 1, textAlign: 'center',
    color: colors.ink, fontSize: 17, fontWeight: '800',
  },

  scroll: { flex: 1 },
  content: { padding: spacing.lg, paddingBottom: spacing.xl * 3 },

  lead: {
    fontSize: 15,
    lineHeight: 23,
    color: colors.text,
    marginBottom: spacing.lg,
  },

  nudge: {
    flexDirection: 'row',
    gap: spacing.sm,
    backgroundColor: colors.warningSoft,
    borderRadius: radius.lg,
    padding: spacing.md,
    marginBottom: spacing.lg,
    borderWidth: 1,
    borderColor: colors.warning + '33',
  },
  nudgeText: { flex: 1, fontSize: 13, color: colors.warmInk, lineHeight: 19 },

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
    width: 48, height: 48, borderRadius: radius.lg,
    alignItems: 'center', justifyContent: 'center',
    flexShrink: 0,
  },
  optionTitle: { fontSize: 15, fontWeight: '800', color: colors.ink, marginBottom: 2 },
  optionBody: { fontSize: 13, color: colors.muted, lineHeight: 18 },
  radioCircle: {
    width: 22, height: 22, borderRadius: 11,
    borderWidth: 2, borderColor: colors.line,
    flexShrink: 0,
  },

  disclaimer: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginTop: spacing.xl,
    backgroundColor: colors.surfaceAlt,
    borderRadius: radius.lg,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.line,
  },
  disclaimerText: { flex: 1, fontSize: 12, color: colors.muted, lineHeight: 18 },

  continueBtn: {
    marginTop: spacing.xl,
    backgroundColor: colors.brand,
    borderRadius: radius.pill,
    paddingVertical: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
  },
  continueBtnDisabled: { opacity: 0.4 },
  continueBtnText: { color: '#fff', fontSize: 16, fontWeight: '800' },
});
