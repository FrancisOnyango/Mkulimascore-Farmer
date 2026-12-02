import React, { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Body, Caption } from '@/components/Typography';
import { Input } from '@/components/Input';
import { colors, radius, spacing } from '@/constants/theme';
import type { ContextualQuestion } from '@/lib/intelligence/contextualQuestions';

export function ContextualQuestionCard({
  question,
  onAnswer,
  onDismiss,
  saving = false,
}: {
  question: ContextualQuestion;
  onAnswer: (attributeKey: string, value: string, enterpriseId?: string) => Promise<void>;
  onDismiss: () => void;
  saving?: boolean;
}) {
  const [inputValue, setInputValue] = useState('');
  const [localSaving, setLocalSaving] = useState(false);
  const busy = saving || localSaving;

  async function handleInlineSave() {
    if (!inputValue.trim() || !question.attributeKey) return;
    setLocalSaving(true);
    try {
      await onAnswer(question.attributeKey, inputValue.trim(), question.enterpriseId);
    } finally {
      setLocalSaving(false);
    }
  }

  return (
    <View style={styles.card}>
      {/* Header row */}
      <View style={styles.header}>
        <View style={styles.iconWrap}>
          <Ionicons name="chatbubble-ellipses-outline" size={16} color={colors.earthMid} />
        </View>
        <Caption style={styles.context} numberOfLines={1}>{question.context}</Caption>
        <Pressable onPress={onDismiss} accessibilityRole="button" accessibilityLabel="Skip this question" style={styles.skipBtn}>
          <Caption style={styles.skipText}>Skip</Caption>
        </Pressable>
      </View>

      {/* Question text */}
      <Body style={styles.questionText}>{question.question}</Body>

      {/* Answer UI */}
      {question.responseType === 'inline_date' || question.responseType === 'inline_number' ? (
        <View style={styles.inlineRow}>
          <View style={{ flex: 1 }}>
            <Input
              label=""
              value={inputValue}
              onChangeText={setInputValue}
              keyboardType={question.responseType === 'inline_number' ? 'decimal-pad' : 'default'}
              placeholder={question.placeholder ?? (question.responseType === 'inline_date' ? 'YYYY-MM-DD' : '0')}
              hint={question.unit}
            />
          </View>
          <Pressable
            onPress={() => void handleInlineSave()}
            disabled={busy || !inputValue.trim()}
            style={[styles.saveBtn, (busy || !inputValue.trim()) && styles.saveBtnDisabled]}
            accessibilityRole="button"
          >
            <Caption style={styles.saveBtnText}>{busy ? '…' : 'Save'}</Caption>
          </Pressable>
        </View>
      ) : question.responseType === 'yes_no' ? (
        <View style={styles.yesNoRow}>
          <Pressable
            onPress={() => {
              if (question.yesRoute) {
                router.push({ pathname: question.yesRoute as never, params: question.yesParams });
              }
              onDismiss();
            }}
            style={styles.yesBtn}
            accessibilityRole="button"
          >
            <Caption style={styles.yesBtnText}>{question.yesLabel ?? 'Yes'}</Caption>
          </Pressable>
          <Pressable
            onPress={onDismiss}
            style={styles.noBtn}
            accessibilityRole="button"
          >
            <Caption style={styles.noBtnText}>{question.noLabel ?? 'Not yet'}</Caption>
          </Pressable>
        </View>
      ) : (
        /* cta */
        <Pressable
          onPress={() => {
            if (question.ctaRoute) {
              router.push({ pathname: question.ctaRoute as never, params: question.ctaParams });
            }
            onDismiss();
          }}
          style={styles.ctaBtn}
          accessibilityRole="button"
        >
          <Caption style={styles.ctaBtnText}>{question.ctaLabel ?? 'Tell us'}</Caption>
          <Ionicons name="chevron-forward" size={12} color={colors.earthMid} />
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.earthSoft,
    borderWidth: 1,
    borderColor: `${colors.earthMid}30`,
    borderRadius: radius.lg,
    padding: spacing.md,
    gap: spacing.sm,
  },

  header: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  iconWrap: {
    width: 28, height: 28, borderRadius: radius.pill,
    backgroundColor: colors.surface,
    alignItems: 'center', justifyContent: 'center',
    flexShrink: 0,
  },
  context: { flex: 1, color: colors.earthMid, fontWeight: '700', fontSize: 11 },
  skipBtn: { paddingHorizontal: spacing.sm, paddingVertical: 4 },
  skipText: { color: colors.muted, fontWeight: '600' },

  questionText: { fontWeight: '700', fontSize: 14, lineHeight: 20, color: colors.earth },

  inlineRow: { flexDirection: 'row', alignItems: 'flex-end', gap: spacing.sm },
  saveBtn: {
    height: 44, minWidth: 60, borderRadius: radius.md,
    backgroundColor: colors.earthMid,
    alignItems: 'center', justifyContent: 'center',
    paddingHorizontal: spacing.md,
    marginBottom: spacing.lg,  // align with Input bottom margin
  },
  saveBtnDisabled: { opacity: 0.4 },
  saveBtnText: { color: '#fff', fontWeight: '800' },

  yesNoRow: { flexDirection: 'row', gap: spacing.sm },
  yesBtn: {
    flex: 1, height: 40, borderRadius: radius.md,
    backgroundColor: colors.earthMid,
    alignItems: 'center', justifyContent: 'center',
  },
  yesBtnText: { color: '#fff', fontWeight: '800' },
  noBtn: {
    flex: 1, height: 40, borderRadius: radius.md,
    borderWidth: 1, borderColor: `${colors.earthMid}40`,
    alignItems: 'center', justifyContent: 'center',
  },
  noBtnText: { color: colors.earthMid, fontWeight: '700' },

  ctaBtn: {
    flexDirection: 'row', alignItems: 'center', gap: 4,
    alignSelf: 'flex-start',
    paddingVertical: 6,
  },
  ctaBtnText: { color: colors.earthMid, fontWeight: '800' },
});
