import React, { useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { AppShell } from '@/components/AppShell';
import { Body, Caption, Eyebrow, H2, H3 } from '@/components/Typography';
import { Card } from '@/components/Card';
import { Input } from '@/components/Input';
import { SuggestInput } from '@/components/SuggestInput';
import { PrimaryButton } from '@/components/PrimaryButton';
import { institutionSuggestions } from '@/lib/onboarding/valueChains';
import { useAppData } from '@/context/AppDataContext';
import { FarmerAppService } from '@/application/FarmerAppService';
import { colors, spacing } from '@/constants/theme';

const BENEFITS = [
  {
    icon: 'shield-checkmark-outline' as const,
    title: 'Your farm profile gets stronger',
    detail: 'The cooperative can confirm your farm details, which strengthens your profile for future products.',
  },
  {
    icon: 'cash-outline' as const,
    title: 'Matched to their products',
    detail: 'Input credit, savings groups, and loan products from this institution can be matched to your profile.',
  },
  {
    icon: 'lock-closed-outline' as const,
    title: 'You control what they see',
    detail: 'Nothing is shared until you give permission. The connection request is just a first step.',
  },
];

export default function ConnectInstitution() {
  const { settings, refresh } = useAppData();
  const sw = settings.language === 'sw';
  const [name, setName] = useState('');
  const [memberNumber, setMemberNumber] = useState('');
  const [saving, setSaving] = useState(false);

  async function save() {
    if (!name.trim()) {
      Alert.alert(
        sw ? 'Jina la taasisi' : 'Institution name',
        sw ? 'Andika jina la SACCO au ushirika.' : 'Enter the SACCO or cooperative name.'
      );
      return;
    }
    setSaving(true);
    try {
      await FarmerAppService.requestInstitutionLink(name.trim(), memberNumber.trim() || undefined);
      await refresh();
      Alert.alert(
        sw ? 'Ombi limetumwa' : 'Connection request sent',
        sw
          ? 'Itaendelea kusubiri taasisi ikuthibitishe.'
          : 'This stays pending until the institution confirms you. We will notify you when they respond.'
      );
      router.back();
    } catch {
      Alert.alert(
        sw ? 'Haikuweza kuhifadhiwa' : 'Could not save',
        sw
          ? 'Jaribu tena ukiwa na muunganisho. Pasipoti yako haijabadilika.'
          : 'Try again when you have a signal. Your Passport was not changed.'
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <AppShell>
      <Eyebrow>{sw ? 'Muunganisho wa taasisi' : 'Institution connection'}</Eyebrow>
      <H2 style={{ marginTop: spacing.sm }}>
        {sw ? 'Unganisha SACCO au ushirika' : 'Connect a SACCO or cooperative'}
      </H2>
      <Body style={styles.lead}>
        {sw
          ? 'Hii inatuma ombi tu. Haitashiriki rekodi zako hadi uruhusie na wathibitishe.'
          : 'This sends a request only. It does not share your records until you allow it and they confirm you.'}
      </Body>

      <Card style={styles.benefitsCard}>
        <Caption style={styles.benefitsLabel}>
          {sw ? 'Kwa nini uunganishe?' : 'Why connect?'}
        </Caption>
        <View style={{ gap: spacing.md, marginTop: spacing.sm }}>
          {BENEFITS.map((b) => (
            <View key={b.icon} style={styles.benefitRow}>
              <View style={styles.benefitIcon}>
                <Ionicons name={b.icon} size={18} color={colors.brand} />
              </View>
              <View style={{ flex: 1 }}>
                <H3 style={styles.benefitTitle}>{b.title}</H3>
                <Caption style={{ color: colors.muted }}>{b.detail}</Caption>
              </View>
            </View>
          ))}
        </View>
      </Card>

      <SuggestInput
        label={sw ? 'Jina la taasisi' : 'Institution name'}
        value={name}
        onChangeText={setName}
        placeholder={sw ? 'Andika jina la SACCO au ushirika' : 'Start typing the SACCO or cooperative'}
        suggestions={institutionSuggestions()}
        autoCapitalize="words"
      />
      <Input
        label={sw ? 'Nambari ya mwanachama' : 'Member number'}
        value={memberNumber}
        onChangeText={setMemberNumber}
        placeholder={sw ? 'Si lazima' : 'Optional'}
        hint={sw ? 'Ikiwa tayari una nambari.' : 'Only if you already have one.'}
        autoComplete="off"
      />
      <View style={{ marginTop: spacing.md }}>
        <PrimaryButton
          label={saving ? (sw ? 'Inatuma...' : 'Sending...') : (sw ? 'Tuma ombi la muunganisho' : 'Send connection request')}
          disabled={saving || !name.trim()}
          onPress={() => void save()}
        />
      </View>
      <Caption style={styles.note}>
        {sw
          ? 'Hali itaonyeshwa kama "ombi linasubiri" hadi ithibitishwe.'
          : 'Status shows as connection pending until the institution confirms you.'}
      </Caption>
    </AppShell>
  );
}

const styles = StyleSheet.create({
  lead: { marginTop: spacing.sm, marginBottom: spacing.xl, color: colors.muted },
  benefitsCard: { backgroundColor: colors.brandSoft, borderColor: colors.brand + '33', marginBottom: spacing.xl },
  benefitsLabel: { textTransform: 'uppercase', letterSpacing: 0.5, fontWeight: '800', color: colors.brandDark },
  benefitRow: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md },
  benefitIcon: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  benefitTitle: { fontSize: 14, marginBottom: 2 },
  note: { marginTop: spacing.lg, textAlign: 'center', color: colors.muted },
});
