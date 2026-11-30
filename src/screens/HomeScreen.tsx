/**
 * Home = healthcare dashboard. Top: wordmark + one real-data status line. Hero "오늘의 액션" card per stage
 * (before / analyzing / analyzed / routine / completed), then two summary cards (similarity, this week) and the
 * AI coach shortcut. Cards enter in sequence, numbers roll in on the UI thread. Missing data shows an empty
 * state — nothing is invented.
 */
import React, { useCallback } from 'react';
import { ActivityIndicator, StyleSheet, View, type LayoutChangeEvent, type ViewStyle } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Circle, Defs, LinearGradient as SvgGradient, Path, Stop } from 'react-native-svg';
import { Badge, Button, ErrorNotice, Screen, Text, Wordmark, colors, elevation, gray, illustrations, metric, radius, type } from '../components/ui';
import { AnimatedNumber, FadeIn, PressableScale, ProgressFill, Pulse, ScoreRing } from '../components/motion';
import { IllustrationStage, Portrait, RadialGlow } from '../components/brand';
import { useApp } from '../state/AppState';
import { useNickname } from '../state/useNickname';
import { greeting } from '../lib/nickname';
import { useProgressRecords } from '../state/ProgressState';
import { useTask } from '../lib/useTask';
import { useProgressData } from '../lib/useProgressData';
import { useMeasureOptions, useNewMeasurement, useReanalyze, useStartAnalysis } from '../state/useStartAnalysis';
import { displayProgress } from '../lib/routine-progress';
import { analyzingPhase, dayFocus, homeStage, homeStatusLine, ROUTINE_WEEKS, similaritySummary, weekDone, weekStrip, type AnalyzingPhase, type WeekDot } from '../lib/home-state';
import { validProgressScore } from '../lib/progress-history';
import type { RootNavigation } from '../navigation';

type IconName = React.ComponentProps<typeof Ionicons>['name'];

export default function HomeScreen() {
  const app = useApp(); const task = useTask(); const nav = useNavigation<RootNavigation>();
  const start = useStartAnalysis(task.run); const reanalyze = useReanalyze(task.run);
  const newMeasurement = useNewMeasurement(task.run); const options = useMeasureOptions();
  const { nickname } = useNickname();
  const records = useProgressRecords();
  const load = useCallback((signal: AbortSignal) => records.history(signal), [records.history]);
  const history = useProgressData(load);

  const input = { hasSession: Boolean(app.session), draft: app.draft, analysisDone: Boolean(app.analysis), analysisStatus: app.session?.steps.analysis.overall_status, routine: app.routine };
  const stage = homeStage(input);
  const phase = analyzingPhase(input);
  const progress = app.routine?.progress ?? null;
  // First refresh still running: show a skeleton rather than flashing the "before" card.
  const loading = app.busy && !app.config;

  return <Screen refreshing={app.busy} onRefresh={() => { void app.refresh(); history.refresh(); }}>
      <View style={styles.top}>
        <View style={{ flex: 1, gap: 6 }}>
          <Wordmark />
          {!loading && <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            {(stage === 'routine' || (stage === 'analyzing' && phase === 'running')) && <Pulse mode="opacity"><View style={styles.liveDot} /></Pulse>}
            <Text accessibilityRole="header" numberOfLines={1} style={[type('body2', 'medium'), { color: colors.muted, flexShrink: 1 }]}>{greeting(nickname, homeStatusLine(stage, { phase, progress }))}</Text>
          </View>}
        </View>
        <PressableScale accessibilityRole="button" accessibilityLabel="운동·변경 기록" onPress={() => nav.navigate('History')} hitSlop={6} style={styles.iconButton}><Ionicons name="time-outline" size={22} color={colors.ink} /></PressableScale>
      </View>
      <ErrorNotice message={task.error || app.error} retry={() => void app.refresh()} />
      <FadeIn index={0}>{loading ? <HeroSkeleton /> : <HeroCard stage={stage} phase={phase} busy={task.busy} onStart={() => start()} onReanalyze={reanalyze} />}</FadeIn>
      <FadeIn index={1} style={{ flexDirection: 'row', gap: 12 }}>
        <SimilarityCard data={history.data?.items ?? null} busy={history.busy} error={history.error} onPress={() => nav.navigate('Progress')} />
        <WeekCard onPress={() => nav.navigate('Main', { screen: 'Routine' })} />
      </FadeIn>
      <FadeIn index={2}><CoachCard onPress={() => nav.navigate('Coach')} /></FadeIn>
      {options.newMeasurement && stage !== 'completed' && <FadeIn index={3}><Button variant="ghost" title="새로 측정하기" icon="camera-reverse-outline" busy={task.busy} onPress={newMeasurement} /></FadeIn>}
      <Text style={[type('caption'), { color: colors.subtle }]}>{app.config?.local_demo ? '로컬 체험 · 분석과 코치는 샘플이며 운동 기록은 저장됩니다.' : '사진 기반 비교는 운동 계획을 위한 참고 정보예요.'}</Text>
  </Screen>;
}

// ─── Hero ────────────────────────────────────────────────────────────────────

/**
 * Neutral hero surface (user feedback: yellow outline + yellow-tinted gradient read cheap). Depth comes from a
 * quiet Gray 800 → Gray 900 gradient, a faint white top-left sheen, a 7% white hairline and a soft shadow.
 * Yellow is left for information only: the progress ring, today's dot and the one primary CTA. `tone` is kept
 * for call sites but no longer changes colour.
 */
function HeroShell({ children }: React.PropsWithChildren<{ tone: 'accent' | 'neutral' }>) {
  return <View style={[styles.hero, elevation.hero as ViewStyle]}>
    {/* Background layers clipped to the card (the card itself must not clip, or the shadow would be cut). */}
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { borderRadius: radius.dayCard, overflow: 'hidden' }]}>
      <LinearGradient colors={[gray[800], gray[850], gray[900]]} locations={[0, 0.55, 1]} start={{ x: 0, y: 0 }} end={{ x: 0.9, y: 1 }} style={StyleSheet.absoluteFill} />
      <RadialGlow width={280} color="#FFFFFF" opacity={0.05} style={{ position: 'absolute', top: -120, left: -90 }} />
    </View>
    {children}
  </View>;
}

function HeroSkeleton() {
  return <View accessibilityLabel="홈 정보를 불러오는 중" style={[styles.hero, { borderColor: colors.line, backgroundColor: colors.surface, gap: 14 }]}>
    <Pulse mode="opacity" style={{ gap: 12 }}>
      <View style={[styles.skeleton, { width: 64, height: 22 }]} />
      <View style={[styles.skeleton, { width: '70%', height: 30 }]} />
      <View style={[styles.skeleton, { width: '45%', height: 16 }]} />
      <View style={[styles.skeleton, { height: 52, marginTop: 8 }]} />
    </Pulse>
  </View>;
}

function HeroCard({ stage, phase, busy, onStart, onReanalyze }: { stage: ReturnType<typeof homeStage>; phase: AnalyzingPhase; busy: boolean; onStart: () => void; onReanalyze: () => void }) {
  if (stage === 'routine') return <RoutineHero />;
  if (stage === 'completed') return <CompletedHero busy={busy} onReanalyze={onReanalyze} />;
  if (stage === 'analyzed') return <AnalyzedHero />;
  if (stage === 'analyzing') return <AnalyzingHero phase={phase} busy={busy} onStart={onStart} />;
  return <BeforeHero busy={busy} onStart={onStart} />;
}

function HeroText({ label, title, body, live = false }: { label: string; title: string; body?: string; live?: boolean }) {
  return <View style={{ gap: 8, flex: 1 }}>
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>{live && <Pulse mode="opacity"><View style={styles.liveDot} /></Pulse>}<Text style={[type('caption', 'bold'), { color: colors.accent }]}>{label}</Text></View>
    <Text style={[type('heading2', 'bold'), { color: colors.ink }]}>{title}</Text>
    {body ? <Text style={[type('body2'), { color: colors.muted }]}>{body}</Text> : null}
  </View>;
}

function BeforeHero({ busy, onStart }: { busy: boolean; onStart: () => void }) {
  const app = useApp();
  return <HeroShell tone="neutral">
    <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 8 }}>
      <HeroText label="오늘의 액션" title={'목표 체형과\n지금의 나를 비교해요'} body="사진 두 장이면 준비가 끝나요." />
      <IllustrationStage source={illustrations.photoGuide} width={92} height={124} glow={false} />
    </View>
    <View style={styles.flowRow}>{['사진 등록', 'AI 분석', '맞춤 루틴'].map((step, i) => <React.Fragment key={step}>
      {i > 0 && <Ionicons name="chevron-forward" size={14} color={colors.subtle} />}
      <View style={styles.flowStep}><Text style={[type('caption', 'bold'), { color: colors.accent }]}>{i + 1}</Text><Text style={[type('caption', 'medium'), { color: colors.ink }]}>{step}</Text></View>
    </React.Fragment>)}</View>
    <Button title={app.session ? '분석 이어하기' : '체형 분석 시작'} icon="scan-outline" busy={busy} onPress={onStart} />
  </HeroShell>;
}

function AnalyzingHero({ phase, busy, onStart }: { phase: AnalyzingPhase; busy: boolean; onStart: () => void }) {
  const app = useApp();
  const steps = app.session?.steps.analysis;
  const parts = steps && steps.part_total > 0 ? { done: Math.min(steps.part_done, steps.part_total), total: steps.part_total } : null;
  const copy = phase === 'failed' ? { label: '확인이 필요해요', title: '분석을 마치지\n못했어요', body: '사진을 확인하고 다시 시도해주세요.', cta: '다시 확인하기' }
    : phase === 'running' ? { label: '분석 중', title: 'AI가 체형을\n비교하고 있어요', body: parts ? `부위 ${parts.done} / ${parts.total} 분석 완료` : '끝나면 결과를 바로 보여드려요.', cta: '진행 상황 보기' }
    : { label: '이어서 하기', title: '사진 등록을\n이어서 해볼까요?', body: '목표와 현재 사진을 모두 올리면 분석을 시작해요.', cta: '이어서 등록하기' };
  return <HeroShell tone="neutral">
    <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 8 }}>
      <HeroText label={copy.label} title={copy.title} body={copy.body} live={phase === 'running'} />
      <IllustrationStage source={illustrations.coachThinking} width={96} height={110} glow={false} />
    </View>
    {phase === 'running' && parts && <ProgressFill value={(parts.done / parts.total) * 100} height={6} />}
    <Button title={copy.cta} variant={phase === 'failed' ? 'outline' : 'primary'} busy={busy} onPress={onStart} />
  </HeroShell>;
}

function AnalyzedHero() {
  const app = useApp(); const nav = useNavigation<RootNavigation>();
  const score = app.analysis?.overall?.similarity_score;
  const valid = typeof score === 'number' && validProgressScore(score);
  return <HeroShell tone="neutral">
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
      <HeroText label="분석 완료" title={'나에게 맞는 루틴을\n만들 차례예요'} body="결과를 확인하고 운동할 날을 고르세요." />
      {valid ? <ScoreRing score={score} size={88} stroke={7} accessibilityLabel={`목표 체형 유사도 ${Math.round(score)}점, 100점 만점`}>
        <AnimatedNumber value={Math.round(score)} style={[metric.md, { color: colors.ink }]} delay={200} />
        <Text style={[type('caption'), { color: colors.muted }]}>유사도</Text>
      </ScoreRing> : <IllustrationStage source={illustrations.coachApplied} width={96} height={96} glow={false} />}
    </View>
    <Button title="결과 보고 루틴 만들기" icon="arrow-forward" onPress={() => nav.navigate('Main', { screen: 'Analysis' })} />
  </HeroShell>;
}

function RoutineHero() {
  const app = useApp(); const nav = useNavigation<RootNavigation>();
  const routine = app.routine!; const progress = routine.progress;
  const shown = displayProgress(progress);
  const day = app.today?.day ?? routine.days.find(d => d.day_order === progress.next_day_order) ?? null;
  const focus = dayFocus(day);
  const strip = weekStrip(progress, routine.exercise_days_per_week);
  const week = Math.min(ROUTINE_WEEKS, Math.max(1, progress.cycle_no));
  const meta = [day?.exercises.length ? `운동 ${day.exercises.length}개` : null, day?.estimated_duration_min ? `약 ${day.estimated_duration_min}분` : null].filter(Boolean).join(' · ');
  return <HeroShell tone="accent">
    <View style={{ flexDirection: 'row', gap: 14, alignItems: 'center' }}>
      <View style={{ flex: 1, gap: 8 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}><Badge>DAY {shown.nextDay}</Badge><Text style={[type('caption', 'medium'), { color: colors.muted }]}>{week}주차</Text></View>
        <Text style={[type('heading2', 'bold'), { color: colors.ink }]} numberOfLines={2}>{focus ?? '오늘의 루틴'}</Text>
        {meta ? <Text style={[type('body2'), { color: colors.muted }]}>{meta}</Text> : null}
      </View>
      <ScoreRing score={shown.percent} size={96} stroke={8} delay={150} accessibilityLabel={`전체 루틴 ${shown.percent}% 진행, ${shown.completedCount}/${shown.totalCount}회 완료`}>
        <AnimatedNumber value={shown.percent} suffix="%" style={[metric.md, { color: colors.ink }]} suffixStyle={{ fontSize: 13 }} delay={250} />
        <Text style={[type('caption'), { color: colors.muted }]}>{shown.completedCount}/{shown.totalCount}회</Text>
      </ScoreRing>
    </View>
    <WeekStripView strip={strip} />
    <Button title="오늘의 운동 시작" icon="play" onPress={() => nav.navigate('Workout')} />
  </HeroShell>;
}

function WeekStripView({ strip }: { strip: WeekDot[] }) {
  const done = weekDone(strip);
  return <View accessible accessibilityLabel={`이번 주 ${strip.length}일 중 ${done}일 완료`} style={{ gap: 8 }}>
    <Text style={[type('caption', 'medium'), { color: colors.muted }]}>이번 주 {done}/{strip.length}일</Text>
    <View style={{ flexDirection: 'row', gap: 8 }}>{strip.map((dot, i) => <View key={i} style={{ flex: 1, alignItems: 'center', gap: 4 }}>
      {dot === 'next'
        // Today = the one yellow dot; done = yellow check on the neutral chip; later days = muted number.
        ? <View style={[styles.weekDot, { backgroundColor: colors.raised }]}><Text style={[type('caption', 'bold'), { color: colors.ink }]}>{i + 1}</Text><Pulse peak={1.3} style={styles.todayDot}><View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: colors.accent }} /></Pulse></View>
        : <View style={[styles.weekDot, { backgroundColor: colors.raised }]}>
          {dot === 'done' ? <Ionicons name="checkmark" size={16} color={colors.accent} /> : <Text style={[type('caption', 'medium'), { color: colors.muted }]}>{i + 1}</Text>}
        </View>}
    </View>)}</View>
  </View>;
}

function CompletedHero({ busy, onReanalyze }: { busy: boolean; onReanalyze: () => void }) {
  const app = useApp(); const nav = useNavigation<RootNavigation>();
  const shown = app.routine ? displayProgress(app.routine.progress) : null;
  return <HeroShell tone="accent">
    <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 8 }}>
      <HeroText label="4주 완주" title={'4주 루틴을\n모두 마쳤어요'} body={`${shown ? `${shown.completedCount}회 운동 완료. ` : ''}변화된 몸을 다시 찍어 목표와 비교해보세요.`} />
      <IllustrationStage source={illustrations.workoutComplete} width={104} height={110} glow={false} />
    </View>
    <Button title="변화된 몸 다시 분석하기" icon="scan-outline" busy={busy} onPress={onReanalyze} />
    <Button variant="outline" title="운동 기록 돌아보기" onPress={() => nav.navigate('History')} />
  </HeroShell>;
}

// ─── Summary cards ───────────────────────────────────────────────────────────

function MiniCard({ title, icon, onPress, accessibilityLabel, children }: React.PropsWithChildren<{ title: string; icon: IconName; onPress: () => void; accessibilityLabel: string }>) {
  return <PressableScale scaleTo={0.97} accessibilityRole="button" accessibilityLabel={accessibilityLabel} onPress={onPress} style={styles.mini}>
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}><Ionicons name={icon} size={14} color={colors.muted} /><Text style={[type('caption', 'medium'), { color: colors.muted, flex: 1 }]}>{title}</Text><Ionicons name="chevron-forward" size={14} color={colors.subtle} /></View>
    {children}
  </PressableScale>;
}

function SimilarityCard({ data, busy, error, onPress }: { data: import('../../shared/contracts').ProgressRecord[] | null; busy: boolean; error: string | null; onPress: () => void }) {
  const summary = data ? similaritySummary(data) : null;
  const label = summary?.score != null ? `최근 체형 유사도 ${Math.round(summary.score)}점${summary.delta != null ? `, 첫 기록 대비 ${summary.delta > 0 ? '+' : ''}${Math.round(summary.delta)}점` : ''}. 변화 기록 보기` : '변화 기록 보기';
  return <MiniCard title="최근 체형 유사도" icon="trending-up-outline" onPress={onPress} accessibilityLabel={label}>
    {!data && busy ? <ActivityIndicator color={colors.accent} style={{ marginVertical: 18 }} />
      : !summary ? <Text style={[type('body2'), { color: colors.muted }]}>{error ? '기록을 불러오지 못했어요' : '기록 없음'}</Text>
      : summary.score == null ? <View style={{ gap: 4 }}><Text style={[type('body1', 'bold'), { color: colors.ink }]}>아직 기록이 없어요</Text><Text style={[type('caption'), { color: colors.muted }]}>분석을 마치면 매달 쌓여요</Text></View>
      : <View style={{ gap: 6 }}>
        <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 6 }}>
          <AnimatedNumber value={Math.round(summary.score)} suffix="점" style={[metric.lg, { color: colors.ink }]} suffixStyle={{ fontSize: 15 }} delay={120} />
        </View>
        <Delta delta={summary.delta} />
        {summary.points.length > 1 && <Sparkline points={summary.points} />}
        {summary.includesDemo && <Text style={[type('caption'), { color: colors.muted }]}>예시 기록 포함</Text>}
      </View>}
  </MiniCard>;
}

function Delta({ delta }: { delta: number | null }) {
  if (delta == null) return <Text style={[type('caption'), { color: colors.muted }]}>첫 기록이에요</Text>;
  const value = Math.round(delta);
  if (value === 0) return <Text style={[type('caption', 'medium'), { color: colors.muted }]}>첫 기록과 같아요</Text>;
  // Same wording/colours as the progress screen badge: +n green, -n warning, sign only (no extra arrow).
  const up = value > 0;
  return <Text style={[type('caption', 'bold'), { color: up ? colors.success : colors.warning, fontVariant: ['tabular-nums'] }]}>{`${up ? '+' : ''}${value}점 · 첫 기록 대비`}</Text>;
}

/** Tiny trend line (oldest → latest) with the latest point marked. Drawn at the measured width so strokes stay crisp. */
function Sparkline({ points, height = 34 }: { points: { x: number; y: number }[]; height?: number }) {
  const [width, setWidth] = React.useState(0);
  const pad = 4;
  const xy = (p: { x: number; y: number }) => [pad + p.x * (width - pad * 2), pad + (1 - p.y) * (height - pad * 2)] as const;
  const line = width ? points.map((p, i) => { const [x, y] = xy(p); return `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`; }).join(' ') : '';
  const last = width ? xy(points[points.length - 1]) : null;
  return <View onLayout={(e: LayoutChangeEvent) => setWidth(Math.round(e.nativeEvent.layout.width))} style={{ height }} accessible={false}>
    {width > 0 && <Svg width={width} height={height}>
      <Defs><SvgGradient id="spark" x1="0" y1="0" x2="1" y2="0"><Stop offset="0" stopColor={colors.accent} stopOpacity={0.35} /><Stop offset="1" stopColor={colors.accent} stopOpacity={1} /></SvgGradient></Defs>
      <Path d={line} stroke="url(#spark)" strokeWidth={2} fill="none" strokeLinecap="round" strokeLinejoin="round" />
      {last && <Circle cx={last[0]} cy={last[1]} r={3.5} fill={colors.accent} stroke={colors.surface} strokeWidth={1.5} />}
    </Svg>}
  </View>;
}

function WeekCard({ onPress }: { onPress: () => void }) {
  const app = useApp(); const routine = app.routine;
  if (!routine) return <MiniCard title="이번 주 운동" icon="barbell-outline" onPress={onPress} accessibilityLabel="이번 주 운동, 루틴 전. 루틴 탭 열기">
    <View style={{ gap: 4 }}><Text style={[type('body1', 'bold'), { color: colors.ink }]}>루틴 전</Text><Text style={[type('caption'), { color: colors.muted }]}>분석 후 루틴을 만들면 진행률이 보여요</Text></View>
  </MiniCard>;
  const strip = weekStrip(routine.progress, routine.exercise_days_per_week);
  const done = weekDone(strip); const shown = displayProgress(routine.progress);
  const week = Math.min(ROUTINE_WEEKS, Math.max(1, routine.progress.cycle_no));
  return <MiniCard title="이번 주 운동" icon="barbell-outline" onPress={onPress} accessibilityLabel={`${week}주차, 이번 주 ${strip.length}일 중 ${done}일 완료, 전체 ${shown.percent}%. 루틴 탭 열기`}>
    <View style={{ gap: 6 }}>
      <View style={{ flexDirection: 'row', alignItems: 'flex-end' }}>
        <AnimatedNumber value={done} style={[metric.lg, { color: colors.ink }]} delay={160} />
        <Text style={[type('body1', 'medium'), { color: colors.muted, marginBottom: 4 }]}> / {strip.length}일</Text>
      </View>
      <Text style={[type('caption'), { color: colors.muted }]}>{week}주차 · 전체 {shown.percent}%</Text>
      {/* The bar shows this week (done / target), matching the big number above; overall % stays in the caption. */}
      <ProgressFill value={strip.length ? (done / strip.length) * 100 : 0} height={6} />
    </View>
  </MiniCard>;
}

function CoachCard({ onPress }: { onPress: () => void }) {
  const app = useApp();
  const recent = app.coach?.reply?.trim();
  return <PressableScale scaleTo={0.985} accessibilityRole="button" accessibilityLabel={`AI 코치에게 물어보기${recent ? `. 최근 대화: ${recent}` : ''}`} onPress={onPress} style={styles.coach}>
    <Portrait source={illustrations.coachThinking} size={60} glow={false} />
    <View style={{ flex: 1, gap: 4 }}>
      <Text style={[type('body1', 'bold'), { color: colors.ink }]}>AI 코치에게 물어보기</Text>
      <Text numberOfLines={2} style={[type('caption'), { color: colors.muted }]}>{recent ? `최근 대화 · ${recent}` : '운동이 힘들었던 부분을 말하면 루틴을 조정해드려요.'}</Text>
    </View>
    <View style={styles.coachArrow}><Ionicons name="chevron-forward" size={18} color={colors.ink} /></View>
  </PressableScale>;
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 56 },
  iconButton: { minWidth: 48, minHeight: 48, alignItems: 'center', justifyContent: 'center', borderRadius: radius.full, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line },
  liveDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.accent },
  hero: { padding: 20, gap: 16, borderRadius: radius.dayCard, borderWidth: 1, borderColor: colors.hairlight, backgroundColor: colors.surface },
  todayDot: { position: 'absolute', bottom: 3 },
  skeleton: { backgroundColor: colors.raised, borderRadius: radius.xs },
  flowRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  flowStep: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingVertical: 6, paddingHorizontal: 10, borderRadius: radius.chip, backgroundColor: 'rgba(34,34,34,0.6)', borderWidth: 1, borderColor: colors.line },
  weekDot: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  mini: { flex: 1, padding: 16, gap: 12, borderRadius: radius.card, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface, minHeight: 150 },
  coach: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 16, borderRadius: radius.card, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface },
  avatar: { width: 64, height: 64, borderRadius: 32, backgroundColor: colors.raised, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  coachArrow: { width: 36, height: 36, borderRadius: 18, backgroundColor: colors.raised, alignItems: 'center', justifyContent: 'center' },
});
