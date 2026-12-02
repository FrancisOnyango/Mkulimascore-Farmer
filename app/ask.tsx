import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  TextInput,
  View
} from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import * as Speech from 'expo-speech';
import { AppShell } from '@/components/AppShell';
import { H2, Body, Caption } from '@/components/Typography';
import { BrandMark } from '@/components/BrandMark';
import { InsightCard } from '@/components/InsightCard';
import { useAppData } from '@/context/AppDataContext';
import { colors, radius, spacing } from '@/constants/theme';
import { startVoiceInput } from '@/lib/voice/voiceInput';
import { startersForScreen } from '@/lib/ai/askPolicy';
import { createAskMkulimaClient } from '@/lib/ai/AskMkulimaService';
import { ASK_UI, localizeAskList } from '@/lib/i18n/askLanguage';
import { getAskMkulimaIntegrationStatus, type AskMkulimaIntegrationStatus } from '@/lib/ai/AskMkulimaIntegration';
import { useMobileLayout } from '@/hooks/useMobileLayout';
import { EvidenceConfirmCard } from '@/components/EvidenceConfirmCard';
import { FarmerAppService } from '@/application/FarmerAppService';
import { extractFromFarmerMessage } from '@/lib/ai/extractionEngine';
import type { AskScreen } from '@/domain/ask';
import type { AskActionCard, AskMkulimaMessage, ExtractedEvidence } from '@/domain/types';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

const CONFIRMABLE_ACTIONS = new Set([
  'create_profile_update_request',
  'profile_update',
  'planting_date',
  'create_activity_draft',
  'activity',
  'save_activity',
  'report_pest_or_disease',
  'pest',
  'disease',
  'submit_impact_report',
  'impact',
  'escalate_to_officer',
  'escalation'
]);

function getContextualStarters({
  weather,
  markets,
  requests,
  farms,
  enterprises,
  records,
  insights,
  outbox
}: Pick<ReturnType<typeof useAppData>, 'weather' | 'markets' | 'requests' | 'farms' | 'enterprises' | 'records' | 'insights' | 'outbox'>): string[] {
  const suggestions: string[] = [];
  if (weather.length) suggestions.push('How is the weather for my farm?');
  if (markets.length) suggestions.push('What is the latest price near me?');
  if (farms.some((farm) => farm.latitude != null)) suggestions.push('Where can I sell near my farm?');
  suggestions.push('What fertilizer prices can you see?');
  if (enterprises.length) suggestions.push('How is my production?');
  if (enterprises.length && records.length >= 2) suggestions.push('Can I get inputs on credit?');
  if (records.some((record) => /cost|expense/i.test(`${record.category} ${record.title}`))) suggestions.push('What have I spent?');
  if (requests.some((request) => request.status === 'open')) suggestions.push('What record is still needed?');
  if (farms.some((farm) => !farm.mapped)) suggestions.push('Is my farm mapped?');
  if (outbox.some((item) => item.state !== 'SYNCED')) suggestions.push('What is still waiting to send?');
  if (suggestions.length === 0) suggestions.push('How is the weather for my farm?');
  return [...new Set(suggestions)].slice(0, 4);
}

export default function AskMkulima() {
  const params = useLocalSearchParams<{ screen?: string; farmId?: string }>();
  const screen = (params.screen as AskScreen | undefined) ?? 'ask';
  const {
    askMessages,
    askMkulima,
    confirmAskDraft,
    confirmAskAction,
    dismissAskDraft,
    clearAskConversation,
    settings,
    weather,
    markets,
    requests,
    farms,
    enterprises,
    records,
    insights,
    outbox,
    offline,
    ready,
    refreshError,
    refresh
  } = useAppData();
  const ui = ASK_UI[settings.language];
  const { screenPad, narrow } = useMobileLayout();
  const insets = useSafeAreaInsets();
  const currentFarm = farms.find((farm) => farm.id === params.farmId) ?? farms[0];
  const currentEnterprise = enterprises.find((enterprise) => enterprise.farmId === currentFarm?.id && enterprise.primary)
    ?? enterprises.find((enterprise) => enterprise.farmId === currentFarm?.id)
    ?? enterprises[0];
  const farmRecordCount = records.filter((record) => !currentFarm || record.associatedFarmId === currentFarm.id).length;
  const starters = useMemo(() => {
    const fromScreen = startersForScreen(screen, settings.language);
    if (fromScreen.length) return fromScreen;
    return localizeAskList(getContextualStarters({ weather, markets, requests, farms, enterprises, records, insights, outbox }), settings.language);
  }, [enterprises, farms, insights, markets, outbox, records, requests, screen, settings.language, weather]);
  const [question, setQuestion] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [failedQuestion, setFailedQuestion] = useState('');
  const [openedSource, setOpenedSource] = useState<string | null>(null);
  const [listening, setListening] = useState(false);
  const [speakingId, setSpeakingId] = useState<string | null>(null);
  const [pendingPhoto, setPendingPhoto] = useState<{ uri: string; dataUrl: string; contentType: string } | null>(null);
  const [integration, setIntegration] = useState<AskMkulimaIntegrationStatus | null>(null);
  const [dismissedEvidence, setDismissedEvidence] = useState<Set<string>>(new Set());
  const [clientEvidence, setClientEvidence] = useState<ExtractedEvidence | null>(null);
  const listRef = useRef<FlatList<AskMkulimaMessage>>(null);
  const showVoice = Platform.OS === 'web';

  useEffect(() => {
    let mounted = true;
    void getAskMkulimaIntegrationStatus().then((status) => {
      if (mounted) setIntegration(status);
    });
    return () => {
      mounted = false;
      Speech.stop();
    };
  }, []);

  async function send(text = question) {
    const photo = pendingPhoto;
    const trimmed = text.trim() || (photo ? ui.photoPrompt : '');
    if ((!trimmed && !photo) || sending) return;
    setSending(true);
    setError(null);
    setQuestion('');
    setPendingPhoto(null);
    setClientEvidence(null);
    const preExtracted = trimmed ? extractFromFarmerMessage(trimmed) : null;
    try {
      let attachmentId: string | undefined;
      if (photo) {
        const client = createAskMkulimaClient();
        const registered = client.registerAttachment
          ? await client.registerAttachment({
              farmId: params.farmId,
              contentType: photo.contentType,
              purpose: 'crop_or_livestock_assessment'
            })
          : null;
        attachmentId = registered?.id;
      }
      await askMkulima(trimmed, {
        screen,
        farmId: params.farmId,
        imageDataUrl: photo?.dataUrl,
        attachmentId
      });
      setFailedQuestion('');
      if (preExtracted) setClientEvidence(preExtracted);
    } catch (sendError) {
      setQuestion(trimmed);
      setFailedQuestion(trimmed);
      const code = sendError instanceof Error ? sendError.message : '';
      setError(
        code === 'ASK_MKULIMA_RATE_LIMITED'
          ? ui.busy
          : code === 'ASK_MKULIMA_TIMEOUT'
            ? ui.timeout
            : code === 'AUTH_REQUIRED'
              ? ui.auth
              : ui.fail
      );
    } finally {
      setSending(false);
    }
  }

  async function pickPhoto() {
    try {
      const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) {
        Alert.alert(ui.title, ui.photoFail);
        return;
      }
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        quality: 0.55,
        base64: true,
        allowsEditing: true
      });
      if (result.canceled || !result.assets?.[0]) return;
      const asset = result.assets[0];
      if (!asset.base64) {
        Alert.alert(ui.title, ui.photoFail);
        return;
      }
      const contentType = asset.mimeType?.startsWith('image/') ? asset.mimeType : 'image/jpeg';
      const dataUrl = `data:${contentType};base64,${asset.base64}`;
      setPendingPhoto({ uri: asset.uri, dataUrl, contentType });
      if (!question.trim()) setQuestion(ui.photoPrompt);
    } catch {
      Alert.alert(ui.title, ui.photoFail);
    }
  }

  async function listen() {
    setListening(true);
    try {
      const spoken = await startVoiceInput(settings.language);
      if (spoken) {
        setQuestion(spoken);
        await send(spoken);
      }
    } catch {
      Alert.alert(ui.title, ui.voiceFail);
    } finally {
      setListening(false);
    }
  }

  function toggleSpeech(message: AskMkulimaMessage) {
    if (speakingId === message.id) {
      Speech.stop();
      setSpeakingId(null);
      return;
    }
    Speech.stop();
    setSpeakingId(message.id);
    Speech.speak(message.text, {
      language: settings.language === 'sw' ? 'sw-KE' : 'en-KE',
      onDone: () => setSpeakingId(null),
      onStopped: () => setSpeakingId(null),
      onError: () => setSpeakingId(null)
    });
  }

  async function saveEvidence(messageId: string, evidence: ExtractedEvidence | null | undefined) {
    if (!evidence) return;
    const eid = currentEnterprise?.id;
    const fid = currentFarm?.id;
    const occurredAt = evidence.date ?? new Date().toISOString();
    try {
      if (evidence.category === 'sale' && eid && evidence.amount) {
        await FarmerAppService.submitSale({
          enterpriseId: eid,
          amount: parseFloat(evidence.amount.replace(/,/g, '')),
          currency: 'KES',
          quantity: evidence.quantity ? parseFloat(evidence.quantity) : undefined,
          unit: evidence.unit ?? undefined,
          buyer: evidence.vendor ?? undefined,
          occurredAt,
          note: evidence.suggestedDescription,
        });
      } else if (evidence.category === 'planting' && eid && fid) {
        await FarmerAppService.submitPlanting({
          enterpriseId: eid,
          farmId: fid,
          variety: evidence.variety ?? undefined,
          occurredAt,
          note: evidence.suggestedDescription,
        });
      } else if ((evidence.category === 'harvest' || evidence.category === 'production') && eid) {
        await FarmerAppService.submitProduction({
          enterpriseId: eid,
          metric: evidence.category === 'harvest' ? 'Harvest' : 'Production',
          quantity: evidence.quantity ? parseFloat(evidence.quantity) : 0,
          unit: evidence.unit ?? 'units',
          occurredAt,
          note: evidence.suggestedDescription,
        });
      } else if (evidence.category === 'cost' && eid && evidence.amount) {
        await FarmerAppService.submitCost({
          enterpriseId: eid,
          category: 'Input',
          amount: parseFloat(evidence.amount.replace(/,/g, '')),
          currency: 'KES',
          occurredAt,
          note: evidence.suggestedDescription,
        });
      } else if (evidence.category === 'observation' || evidence.category === 'pest_disease') {
        await FarmerAppService.submitObservation({
          farmId: fid ?? '',
          enterpriseId: eid ?? null,
          kind: 'crop_problem',
          symptoms: [evidence.symptom ?? evidence.pest ?? evidence.disease ?? 'Other'].filter(Boolean) as string[],
          occurredAt,
          note: evidence.suggestedTitle,
        });
      } else {
        await confirmAskAction(
          { type: 'save_evidence', label: evidence.suggestedTitle },
          { farmId: params.farmId, question: evidence.suggestedDescription ?? evidence.suggestedTitle }
        );
      }
    } catch {
      // Ignore — UI stays dismissed regardless
    }
    setDismissedEvidence((prev) => new Set([...prev, messageId]));
    setClientEvidence(null);
  }

  const lastAssistantId = [...askMessages].reverse().find((item) => item.role === 'assistant')?.id;

  return (
    <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={0}>
      <AppShell scroll={false} contentStyle={styles.shell}>
        <View style={[styles.header, { paddingHorizontal: screenPad }]}>
          <Pressable onPress={() => router.back()} accessibilityRole="button" accessibilityLabel="Go back" style={styles.back}>
            <Ionicons name="chevron-back" size={22} color={colors.brandDark} />
          </Pressable>
          <BrandMark size={narrow ? 32 : 36} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <Body style={styles.title} numberOfLines={1}>{ui.title}</Body>
            <Caption style={styles.status} numberOfLines={1}>
              {!ready ? ui.openingBook : offline ? ui.offline : integrationLabel(integration, settings.language)}
            </Caption>
          </View>
          {askMessages.length ? (
            <Pressable onPress={() => void clearAskConversation()} accessibilityRole="button" accessibilityLabel={ui.clear} style={styles.iconBtn}>
              <Ionicons name="trash-outline" size={18} color={colors.muted} />
            </Pressable>
          ) : null}
        </View>

        <FlatList
          ref={listRef}
          style={styles.list}
          data={askMessages}
          keyExtractor={(item) => item.id}
          contentContainerStyle={[styles.listContent, { paddingHorizontal: screenPad }]}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}
          onContentSizeChange={() => listRef.current?.scrollToEnd({ animated: true })}
          ListEmptyComponent={
            <View style={styles.empty}>
              <BrandMark size={narrow ? 48 : 56} />
              <H2 style={styles.emptyTitle}>{ui.emptyTitle}</H2>
              <Body style={styles.emptyBody}>{ui.emptyBody}</Body>
              <View style={styles.contextPanel}>
                <View style={styles.contextHeading}>
                  <Ionicons name="sparkles-outline" size={16} color={colors.brand} />
                  <Caption style={styles.contextEyebrow}>{ui.farmContext}</Caption>
                </View>
                <Body style={styles.contextName} numberOfLines={1}>{currentFarm?.name ?? ui.generalContext}</Body>
                <View style={styles.contextSignals}>
                  {currentFarm ? (
                    <View style={styles.contextSignal}>
                      <Ionicons name="location-outline" size={14} color={colors.success} />
                      <Caption style={styles.contextSignalText} numberOfLines={1}>{currentFarm.location}</Caption>
                    </View>
                  ) : null}
                  {currentEnterprise ? (
                    <View style={styles.contextSignal}>
                      <Ionicons name="leaf-outline" size={14} color={colors.success} />
                      <Caption style={styles.contextSignalText} numberOfLines={1}>{currentEnterprise.name}</Caption>
                    </View>
                  ) : null}
                  <View style={styles.contextSignal}>
                    <Ionicons name="document-text-outline" size={14} color={colors.info} />
                    <Caption style={styles.contextSignalText}>{farmRecordCount} {ui.recordsReady}</Caption>
                  </View>
                </View>
              </View>
              <View style={styles.starters}>
                {starters.map((starter) => (
                  <Pressable key={starter} onPress={() => void send(starter)} disabled={sending} accessibilityRole="button" accessibilityLabel={`Ask: ${starter}`} style={styles.starter}>
                    <Caption style={styles.starterText}>{starter}</Caption>
                  </Pressable>
                ))}
              </View>
              {insights.length > 0 ? (
                <View style={styles.insightSection}>
                  <Caption style={styles.insightKicker}>
                    {settings.language === 'sw' ? 'Akili ya Mkulima' : 'Mkulima intelligence'}
                  </Caption>
                  {insights.map((insight) => (
                    <InsightCard
                      key={insight.id}
                      insight={insight}
                      onPress={() => void send(
                        settings.language === 'sw'
                          ? `Niambie zaidi kuhusu: ${insight.title}`
                          : `Tell me more about: ${insight.title}`
                      )}
                    />
                  ))}
                </View>
              ) : null}
            </View>
          }
          renderItem={({ item }) => {
            const isLast = item.id === lastAssistantId;
            const msgEvidence = item.metadata?.extractedEvidence;
            const fallbackEvidence = isLast && !msgEvidence ? clientEvidence : null;
            const ev = msgEvidence ?? fallbackEvidence;
            return (
              <MessageBubble
                message={item}
                last={isLast}
                sending={sending}
                opened={openedSource === item.id}
                speaking={speakingId === item.id}
                evidenceDismissed={dismissedEvidence.has(item.id)}
                language={settings.language}
                ui={ui}
                extraEvidence={fallbackEvidence}
                onToggleSource={() => setOpenedSource((current) => (current === item.id ? null : item.id))}
                onFollowUp={(followUp) => void send(followUp)}
                onSpeak={() => toggleSpeech(item)}
                onConfirmAction={(card) => void confirmAskAction(card, { farmId: params.farmId, question: item.text })}
                onConfirmDraft={item.metadata?.draft ? () => void confirmAskDraft(item.metadata!.draft!) : undefined}
                onDismissDraft={item.metadata?.draft ? () => void dismissAskDraft() : undefined}
                onSaveEvidence={ev ? () => saveEvidence(item.id, ev) : undefined}
                onDismissEvidence={ev ? () => {
                  setDismissedEvidence((prev) => new Set([...prev, item.id]));
                  if (!msgEvidence) setClientEvidence(null);
                } : undefined}
              />
            );
          }}
          ListFooterComponent={
            sending ? (
              <View style={styles.typingRow}>
                <BrandMark size={28} />
                <View style={styles.typingBubble}>
                  <ActivityIndicator color={colors.brand} size="small" />
                  <Caption style={styles.typingText}>{ui.typing}</Caption>
                </View>
              </View>
            ) : null
          }
        />

        {error ? (
          <View style={[styles.errorRow, { marginHorizontal: screenPad }]}>
            <Caption style={styles.errorText}>{error}</Caption>
            <Pressable onPress={() => void send(failedQuestion)} disabled={!failedQuestion || sending} style={styles.retry}>
              <Caption style={styles.retryText}>{ui.retry}</Caption>
            </Pressable>
          </View>
        ) : null}

        {refreshError && !error ? (
          <View style={[styles.errorRow, { marginHorizontal: screenPad }]}>
            <Caption style={styles.errorText}>{refreshError}</Caption>
            <Pressable onPress={() => void refresh()} style={styles.retry} accessibilityRole="button">
              <Caption style={styles.retryText}>{ui.refreshFarmBook}</Caption>
            </Pressable>
          </View>
        ) : null}

        {pendingPhoto ? (
          <View style={[styles.photoPending, { marginHorizontal: screenPad }]}>
            <Ionicons name="image-outline" size={16} color={colors.brandDark} />
            <Caption style={styles.photoPendingText}>{ui.addPhoto}</Caption>
            <Pressable onPress={() => setPendingPhoto(null)} accessibilityRole="button">
              <Ionicons name="close" size={16} color={colors.muted} />
            </Pressable>
          </View>
        ) : null}

        <View style={[styles.composer, { paddingHorizontal: screenPad, paddingBottom: Math.max(insets.bottom, spacing.md) }]}>
          <Pressable onPress={() => void pickPhoto()} disabled={sending} accessibilityRole="button" accessibilityLabel={ui.addPhoto} style={[styles.voice, sending && styles.disabled]}>
            <Ionicons name="camera-outline" size={20} color={colors.brandDark} />
          </Pressable>
          <TextInput
            value={question}
            onChangeText={setQuestion}
            placeholder={ui.placeholder}
            placeholderTextColor={colors.faint}
            multiline
            maxLength={400}
            editable={!sending}
            accessibilityLabel="Question for Ask Mkulima"
            maxFontSizeMultiplier={1.3}
            style={styles.input}
          />
          {showVoice ? (
            <Pressable onPress={() => void listen()} disabled={sending || listening} accessibilityRole="button" accessibilityLabel="Use voice" style={[styles.voice, (sending || listening) && styles.disabled]}>
              {listening ? <ActivityIndicator color={colors.brandDark} /> : <Ionicons name="mic-outline" size={20} color={colors.brandDark} />}
            </Pressable>
          ) : null}
          <Pressable
            onPress={() => void send()}
            disabled={sending || (!question.trim() && !pendingPhoto)}
            accessibilityRole="button"
            accessibilityLabel="Send"
            style={[styles.send, (sending || (!question.trim() && !pendingPhoto)) && styles.disabled]}
          >
            {sending ? <ActivityIndicator color="#fff" /> : <Ionicons name="arrow-up" size={20} color="#fff" />}
          </Pressable>
        </View>
      </AppShell>
    </KeyboardAvoidingView>
  );
}

function MessageBubble({
  message,
  last,
  sending,
  opened,
  speaking,
  evidenceDismissed,
  language,
  extraEvidence,
  onToggleSource,
  onFollowUp,
  onSpeak,
  onConfirmAction,
  onConfirmDraft,
  onDismissDraft,
  onSaveEvidence,
  onDismissEvidence,
  ui
}: {
  message: AskMkulimaMessage;
  last: boolean;
  sending: boolean;
  opened: boolean;
  speaking: boolean;
  evidenceDismissed: boolean;
  language: 'en' | 'sw';
  extraEvidence?: ExtractedEvidence | null;
  ui: (typeof ASK_UI)[keyof typeof ASK_UI];
  onToggleSource: () => void;
  onFollowUp: (text: string) => void;
  onSpeak: () => void;
  onConfirmAction: (card: AskActionCard) => void;
  onConfirmDraft?: () => void;
  onDismissDraft?: () => void;
  onSaveEvidence?: () => Promise<void>;
  onDismissEvidence?: () => void;
}) {
  if (message.role === 'farmer') {
    return (
      <View style={[styles.bubble, styles.farmerBubble]}>
        <Body style={styles.farmerText}>{message.text}</Body>
      </View>
    );
  }

  const sources = message.metadata?.sources ?? [];
  const localOnly = message.metadata?.localOnly;
  const basis = message.metadata?.basis ?? [];
  const recommendations = message.metadata?.recommendations ?? [];
  const confidence = message.metadata?.confidence;

  return (
    <View style={styles.assistantRow}>
      <BrandMark size={28} />
      <View style={[styles.bubble, styles.assistantBubble]}>
        <View style={styles.briefHeader}>
          <View style={styles.briefTitleRow}>
            <Ionicons name="sparkles-outline" size={15} color={colors.brand} />
            <Caption style={styles.briefTitle}>{ui.decisionBrief}</Caption>
          </View>
          {confidence ? <Caption style={styles.confidence}>{ui.confidence}: {confidence}</Caption> : null}
        </View>
        <Body style={styles.assistantText}>{message.text}</Body>
        {basis.length ? (
          <View style={styles.briefSection}>
            <Caption style={styles.briefSectionTitle}>{ui.whyThisFits}</Caption>
            {basis.slice(0, 3).map((item) => (
              <View key={`${message.id}-basis-${item}`} style={styles.briefLine}>
                <View style={styles.briefDot} />
                <Caption style={styles.briefLineText}>{item}</Caption>
              </View>
            ))}
          </View>
        ) : null}
        {recommendations.length ? (
          <View style={styles.briefSection}>
            <Caption style={styles.briefSectionTitle}>{ui.nextSteps}</Caption>
            {recommendations.slice(0, 3).map((item) => (
              <View key={`${message.id}-step-${item}`} style={styles.briefLine}>
                <Ionicons name="arrow-forward-circle-outline" size={16} color={colors.success} />
                <Caption style={styles.briefLineText}>{item}</Caption>
              </View>
            ))}
          </View>
        ) : null}
        <Pressable onPress={onSpeak} accessibilityRole="button" accessibilityLabel={speaking ? ui.stopListen : ui.listen} style={styles.speakBtn}>
          <Ionicons name={speaking ? 'stop-circle-outline' : 'volume-medium-outline'} size={16} color={colors.brand} />
          <Caption style={styles.speakText}>{speaking ? ui.stopListen : ui.listen}</Caption>
        </Pressable>
        {localOnly ? <Caption style={styles.fromPhone}>{ui.fromPhone}</Caption> : null}
        {message.metadata?.actionCards?.length ? (
          <View style={styles.actionCards}>
            {message.metadata.actionCards.slice(0, 3).map((card) => (
              <Pressable
                key={`${message.id}-${card.type}-${card.label}`}
                onPress={() => {
                  if (CONFIRMABLE_ACTIONS.has(card.type)) {
                    onConfirmAction(card);
                    return;
                  }
                  if (card.type === 'check_weather_window') {
                    onFollowUp('How is the weather for my farm?');
                    return;
                  }
                  onFollowUp(card.label);
                }}
                accessibilityRole="button"
                style={styles.actionCard}
              >
                <Caption style={styles.actionCardText}>
                  {CONFIRMABLE_ACTIONS.has(card.type) ? `${ui.confirmAction}: ${card.label}` : card.label}
                </Caption>
              </Pressable>
            ))}
          </View>
        ) : null}
        {sources.length ? (
          <Pressable onPress={onToggleSource} accessibilityRole="button" style={styles.how}>
            <Caption style={styles.howText}>{opened ? ui.hideHow : ui.how}</Caption>
          </Pressable>
        ) : null}
        {opened ? (
          <View style={styles.sourceBox}>
            {sources.map((item) => (
              <Caption key={`${message.id}-${item.label}`} style={styles.sourceLine}>
                {item.label}. {item.freshness}.{item.limitation ? ` ${item.limitation}` : ''}
              </Caption>
            ))}
          </View>
        ) : null}
        {last && message.metadata?.draft && !sending && onConfirmDraft ? (
          <View style={styles.draftRow}>
            <Pressable onPress={onConfirmDraft} accessibilityRole="button" style={styles.saveDraft}>
              <Caption style={styles.saveDraftText}>{ui.saveDraft}</Caption>
            </Pressable>
            <Pressable onPress={onDismissDraft} accessibilityRole="button" style={styles.skipDraft}>
              <Caption style={styles.skipDraftText}>{ui.notNow}</Caption>
            </Pressable>
          </View>
        ) : null}
        {last && !evidenceDismissed && !sending && onSaveEvidence && onDismissEvidence ? (() => {
          const displayEvidence = message.metadata?.extractedEvidence ?? extraEvidence ?? null;
          return displayEvidence ? (
            <EvidenceConfirmCard
              evidence={displayEvidence}
              language={language}
              onConfirm={onSaveEvidence}
              onDismiss={onDismissEvidence}
            />
          ) : null;
        })() : null}
        {last && message.metadata?.followUps.length && !sending && !message.metadata.draft ? (
          <View style={styles.inlineFollow}>
            {message.metadata.followUps.slice(0, 2).map((followUp) => (
              <Pressable key={followUp} onPress={() => onFollowUp(followUp)} style={styles.followUp}>
                <Caption style={styles.followUpText}>{followUp}</Caption>
              </Pressable>
            ))}
          </View>
        ) : null}
      </View>
    </View>
  );
}

function integrationLabel(status: AskMkulimaIntegrationStatus | null, language: 'en' | 'sw' = 'en') {
  const ui = ASK_UI[language];
  if (!status) return ui.opening;
  if (status.state === 'ready') return ui.live;
  if (status.state === 'auth_required') return ui.phoneSignIn;
  return ui.onPhone;
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.canvas },
  shell: { paddingHorizontal: 0, paddingTop: 0 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingBottom: spacing.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.line
  },
  back: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  title: { color: colors.ink, fontSize: 16, fontWeight: '800' },
  status: { color: colors.muted, fontSize: 11, fontWeight: '700', marginTop: 2 },
  iconBtn: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  list: { flex: 1 },
  listContent: { paddingTop: spacing.md, paddingBottom: spacing.md, gap: spacing.md, flexGrow: 1 },
  empty: { alignItems: 'center', paddingTop: spacing.xxl, paddingHorizontal: spacing.sm },
  emptyTitle: { color: colors.ink, fontSize: 20, fontWeight: '800', marginTop: spacing.lg },
  emptyBody: { color: colors.muted, fontSize: 14, lineHeight: 21, textAlign: 'center', marginTop: spacing.sm, maxWidth: 320 },
  contextPanel: {
    width: '100%',
    maxWidth: 420,
    marginTop: spacing.lg,
    padding: spacing.md,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.surface
  },
  contextHeading: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  contextEyebrow: { color: colors.brand, fontSize: 11, fontWeight: '800', textTransform: 'uppercase' },
  contextName: { color: colors.ink, fontSize: 16, fontWeight: '800', marginTop: spacing.sm },
  contextSignals: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginTop: spacing.sm },
  contextSignal: { flexDirection: 'row', alignItems: 'center', gap: 4, maxWidth: '100%' },
  contextSignalText: { color: colors.muted, fontSize: 12, fontWeight: '700', flexShrink: 1 },
  starters: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: spacing.sm, marginTop: spacing.lg },
  insightSection: { width: '100%', maxWidth: 420, gap: spacing.sm, marginTop: spacing.xl },
  insightKicker: { color: colors.muted, fontSize: 12, fontWeight: '800', textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: spacing.xs },
  starter: {
    minHeight: 38,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.surface,
    justifyContent: 'center',
    paddingHorizontal: spacing.md,
    maxWidth: '100%'
  },
  starterText: { color: colors.brandDark, fontWeight: '800', fontSize: 12 },
  bubble: { maxWidth: '88%', borderRadius: 18, paddingHorizontal: spacing.md, paddingVertical: spacing.md },
  farmerBubble: { alignSelf: 'flex-end', backgroundColor: colors.brandDark, borderBottomRightRadius: 6 },
  farmerText: { color: '#fff', fontSize: 15, lineHeight: 22 },
  assistantRow: { flexDirection: 'row', alignItems: 'flex-end', gap: spacing.sm, maxWidth: '96%' },
  assistantBubble: { flexShrink: 1, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line, borderBottomLeftRadius: 6 },
  briefHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm, marginBottom: spacing.sm },
  briefTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 5, flexShrink: 1 },
  briefTitle: { color: colors.brandDark, fontSize: 12, fontWeight: '900', textTransform: 'uppercase', flexShrink: 1 },
  confidence: { color: colors.success, fontSize: 10, fontWeight: '800', textTransform: 'capitalize' },
  assistantText: { color: colors.text, fontSize: 15, lineHeight: 22 },
  briefSection: { marginTop: spacing.md, gap: 6 },
  briefSectionTitle: { color: colors.ink, fontSize: 12, fontWeight: '800' },
  briefLine: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm },
  briefDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.info, marginTop: 6 },
  briefLineText: { flex: 1, color: colors.muted, fontSize: 12, lineHeight: 18 },
  speakBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: spacing.sm },
  speakText: { color: colors.brand, fontWeight: '800', fontSize: 12 },
  fromPhone: { color: colors.faint, fontSize: 11, fontWeight: '700', marginTop: spacing.sm },
  how: { marginTop: spacing.sm },
  howText: { color: colors.brand, fontWeight: '800', fontSize: 12 },
  actionCards: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginTop: spacing.md },
  actionCard: {
    minHeight: 40,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.brand,
    backgroundColor: colors.brandSoft,
    paddingHorizontal: spacing.md,
    justifyContent: 'center'
  },
  actionCardText: { color: colors.brandDark, fontWeight: '800', fontSize: 13 },
  sourceBox: { marginTop: spacing.sm, backgroundColor: colors.surfaceAlt, borderRadius: radius.md, padding: spacing.sm, gap: 4 },
  sourceLine: { color: colors.muted, fontSize: 12, lineHeight: 18 },
  inlineFollow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginTop: spacing.md },
  draftRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginTop: spacing.md },
  saveDraft: {
    minHeight: 40,
    borderRadius: radius.pill,
    backgroundColor: colors.brandDark,
    justifyContent: 'center',
    paddingHorizontal: spacing.md
  },
  saveDraftText: { color: '#fff', fontWeight: '800', fontSize: 13 },
  skipDraft: {
    minHeight: 40,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.surface,
    justifyContent: 'center',
    paddingHorizontal: spacing.md
  },
  skipDraftText: { color: colors.muted, fontWeight: '800', fontSize: 13 },
  typingRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginTop: spacing.sm },
  typingBubble: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 18,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm
  },
  typingText: { color: colors.muted, fontSize: 13, fontWeight: '700' },
  followUp: {
    minHeight: 36,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.brand,
    paddingHorizontal: spacing.md,
    justifyContent: 'center',
    backgroundColor: colors.brandSoft
  },
  followUpText: { color: colors.brandDark, fontWeight: '800', fontSize: 12 },
  errorRow: {
    marginBottom: spacing.sm,
    padding: spacing.md,
    borderRadius: radius.md,
    backgroundColor: colors.claySoft,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm
  },
  errorText: { flex: 1, color: colors.clay, fontSize: 13, fontWeight: '700', lineHeight: 18 },
  retry: { minHeight: 36, borderRadius: radius.md, backgroundColor: colors.brandDark, paddingHorizontal: spacing.md, justifyContent: 'center' },
  retryText: { color: '#fff', fontWeight: '800' },
  photoPending: {
    marginBottom: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.md,
    backgroundColor: colors.brandSoft,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm
  },
  photoPendingText: { flex: 1, color: colors.brandDark, fontWeight: '700', fontSize: 13 },
  composer: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: spacing.sm,
    paddingTop: spacing.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.line,
    backgroundColor: colors.canvas
  },
  input: {
    flex: 1,
    minHeight: 44,
    maxHeight: 110,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.surface,
    paddingHorizontal: spacing.md,
    paddingVertical: 10,
    fontSize: 15,
    color: colors.text
  },
  send: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.brandDark, alignItems: 'center', justifyContent: 'center' },
  voice: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.brandSoft, alignItems: 'center', justifyContent: 'center' },
  disabled: { opacity: 0.4 }
});
