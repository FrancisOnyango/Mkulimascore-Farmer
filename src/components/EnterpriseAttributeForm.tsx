import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Input } from '@/components/Input';
import { Body, Caption } from '@/components/Typography';
import { colors, radius, spacing } from '@/constants/theme';
import type { AttributeField } from '@/lib/enterprises/attributeSchema';

export function EnterpriseAttributeForm({
  schema,
  values,
  onChange,
}: {
  schema: AttributeField[];
  values: Record<string, string>;
  onChange: (key: string, value: string) => void;
}) {
  if (schema.length === 0) return null;
  return (
    <View style={styles.form}>
      {schema.map((field) => (
        <FieldRow key={field.key} field={field} value={values[field.key] ?? ''} onChange={onChange} />
      ))}
    </View>
  );
}

function FieldRow({
  field,
  value,
  onChange,
}: {
  field: AttributeField;
  value: string;
  onChange: (key: string, value: string) => void;
}) {
  if (field.type === 'boolean') {
    const on = value === '1';
    return (
      <Pressable
        onPress={() => onChange(field.key, on ? '0' : '1')}
        style={[styles.boolRow, on && styles.boolRowOn]}
        accessibilityRole="checkbox"
        accessibilityState={{ checked: on }}
      >
        <View style={[styles.check, on && styles.checkOn]}>
          {on ? <Caption style={styles.checkMark}>✓</Caption> : null}
        </View>
        <View style={{ flex: 1 }}>
          <Body style={[styles.boolLabel, on && styles.boolLabelOn]}>{field.label}</Body>
          {field.hint ? <Caption style={styles.boolHint}>{field.hint}</Caption> : null}
        </View>
      </Pressable>
    );
  }

  if (field.type === 'select' && field.options) {
    return (
      <View style={styles.selectGroup}>
        <Caption style={styles.selectLabel}>{field.label}</Caption>
        <View style={styles.optionRow}>
          {field.options.map((opt) => {
            const active = value === opt;
            return (
              <Pressable
                key={opt}
                onPress={() => onChange(field.key, active ? '' : opt)}
                style={[styles.optionChip, active && styles.optionChipActive]}
                accessibilityRole="radio"
                accessibilityState={{ selected: active }}
              >
                <Caption style={[styles.optionText, active && styles.optionTextActive]}>{opt}</Caption>
              </Pressable>
            );
          })}
        </View>
      </View>
    );
  }

  // text, number, date
  return (
    <Input
      label={field.label}
      value={value}
      onChangeText={(v) => onChange(field.key, v)}
      keyboardType={field.type === 'number' ? 'decimal-pad' : 'default'}
      placeholder={field.placeholder ?? (field.type === 'date' ? 'YYYY-MM-DD' : '')}
      hint={field.unit ? `${field.hint ?? ''} ${field.unit}`.trim() : field.hint}
    />
  );
}

const styles = StyleSheet.create({
  form: { gap: spacing.md },

  boolRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: 48,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.surfaceGlass,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  boolRowOn: { borderColor: colors.brand, backgroundColor: colors.accentSoft },
  check: {
    width: 22, height: 22, borderRadius: 6, borderWidth: 1,
    borderColor: colors.line, alignItems: 'center', justifyContent: 'center',
  },
  checkOn: { backgroundColor: colors.brandDark, borderColor: colors.brandDark },
  checkMark: { color: '#fff', fontWeight: '800', fontSize: 12, lineHeight: 14 },
  boolLabel: { color: colors.text, fontWeight: '600', fontSize: 14 },
  boolLabelOn: { color: colors.brandDark },
  boolHint: { color: colors.muted, marginTop: 2 },

  selectGroup: { gap: spacing.xs },
  selectLabel: { color: colors.text, fontWeight: '600' },
  optionRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  optionChip: {
    paddingHorizontal: spacing.md,
    paddingVertical: 7,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.surfaceAlt,
  },
  optionChipActive: { borderColor: colors.brandDark, backgroundColor: colors.brandSoft },
  optionText: { color: colors.muted, fontSize: 13, fontWeight: '600' },
  optionTextActive: { color: colors.brandDark },
});
