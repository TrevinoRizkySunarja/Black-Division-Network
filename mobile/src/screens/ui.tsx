import { useContext, type ReactNode } from 'react'
import {
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  TextInput,
  View,
  type PressableProps,
  type RefreshControlProps,
  type StyleProp,
  type TextInputProps,
  type TextProps,
  type ViewStyle,
} from 'react-native'
import Animated, { Easing, FadeInDown, useAnimatedStyle, useSharedValue, withSpring, type ScrollHandlerProcessed } from 'react-native-reanimated'
import { SafeAreaInsetsContext } from 'react-native-safe-area-context'
import { hitSize, motion, radius, space, themeButton, typeScale, useTheme } from '../lib/theme'

/* ---- text ---- */

export type Tone = 'text' | 'soft' | 'muted' | 'signal' | 'ok' | 'warn' | 'danger'
type TxtProps = TextProps & { kind?: keyof typeof typeScale; tone?: Tone }

/** All copy goes through here, so size, weight and colour come from the type scale and the palette. */
export function Txt({ kind = 'body', tone = 'text', style, ...rest }: TxtProps) {
  const { c } = useTheme()
  return <Text style={[typeScale[kind], { color: c[tone] }, style]} {...rest} />
}

/** An error, warning or outcome that appears while the screen is open: screen readers announce it. */
export function Notice({ tone = 'danger', children }: { tone?: 'danger' | 'warn' | 'ok'; children: ReactNode }) {
  return (
    <Txt tone={tone} accessibilityLiveRegion="polite">
      {children}
    </Txt>
  )
}

/** The one big title of a screen. The navigation header stays empty, so it is never printed twice. */
export function Title({ children }: { children: ReactNode }) {
  return (
    <Txt kind="title" accessibilityRole="header">
      {children}
    </Txt>
  )
}

export function Label({ children }: { children: ReactNode }) {
  return (
    <Txt kind="label" tone="muted">
      <Txt kind="label" tone="signal">{'// '}</Txt>
      {children}
    </Txt>
  )
}

/** A label that opens a new section: a little more air above it. */
export function Section({ children }: { children: ReactNode }) {
  return (
    <View style={{ marginTop: space.md }}>
      <Label>{children}</Label>
    </View>
  )
}

/** A state is a dot plus a word, never colour alone. */
export function Status({ children, tone, dot }: { children: ReactNode; tone: Tone; dot?: string }) {
  const { c } = useTheme()
  return (
    <View style={styles.status}>
      <View style={{ width: 6, height: 6, borderRadius: radius.pill, backgroundColor: dot ?? c[tone] }} />
      <Txt kind="small" tone={tone}>
        {children}
      </Txt>
    </View>
  )
}

/* ---- screens ---- */

/** Space to keep free at the end of scrolling content: the theme button, the system bar and some air. */
export function useEndPadding(): number {
  const insets = useContext(SafeAreaInsetsContext)
  return themeButton.offset + themeButton.size + space.xl + (insets?.bottom ?? 0)
}

export function Screen({ children }: { children: ReactNode }) {
  const { c } = useTheme()
  return <View style={[styles.screen, { backgroundColor: c.ink }]}>{children}</View>
}

export function Refresh(props: RefreshControlProps) {
  const { c } = useTheme()
  return <RefreshControl tintColor={c.signal} colors={[c.signal]} progressBackgroundColor={c.raised} {...props} />
}

/** Content style of a FlatList screen, with the same rhythm and end as ScreenScroll. */
export function useListStyle(): ViewStyle {
  const paddingBottom = useEndPadding()
  return { ...styles.content, paddingBottom }
}

/** Label, title and whatever belongs above the first item of a list. */
export function ListHead({ label, title, children }: { label: string; title: string; children?: ReactNode }) {
  return (
    <View style={{ gap: space.md }}>
      <Label>{label}</Label>
      <Title>{title}</Title>
      {children}
    </View>
  )
}

type ScreenScrollProps = {
  children: ReactNode
  /** Stays in view above the scrolling part. */
  top?: ReactNode
  refreshing?: boolean
  onRefresh?: () => void
  onScroll?: ScrollHandlerProcessed
  testID?: string
}

/** The standard screen: gutter, vertical rhythm, pull to refresh, and an end that clears the theme button. */
export function ScreenScroll({ children, top, refreshing = false, onRefresh, onScroll, testID = 'screen-scroll' }: ScreenScrollProps) {
  const listStyle = useListStyle()
  return (
    <Screen>
      {top}
      <Animated.ScrollView
        testID={testID}
        onScroll={onScroll}
        scrollEventThrottle={16}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={listStyle}
        refreshControl={onRefresh ? <Refresh refreshing={refreshing} onRefresh={onRefresh} /> : undefined}
      >
        {children}
      </Animated.ScrollView>
    </Screen>
  )
}

/** Content that arrives after a push rises 8 pt into place, one item after the other. Instant with reduced motion. */
export function Reveal({ children, index = 0 }: { children: ReactNode; index?: number }) {
  const { reducedMotion } = useTheme()
  const entering = FadeInDown.duration(motion.duration.panel)
    .delay(Math.min(index, 6) * motion.duration.stagger)
    .easing(Easing.bezier(...motion.ease.out))
    .withInitialValues({ opacity: 0, transform: [{ translateY: space.sm }] })
  return <Animated.View entering={reducedMotion ? undefined : entering}>{children}</Animated.View>
}

/* ---- controls ---- */

const AnimatedPressable = Animated.createAnimatedComponent(Pressable)

type TapProps = Omit<PressableProps, 'style'> & { style?: StyleProp<ViewStyle> }
/** Every pressable surface: a short press-down; with reduced motion it only dims. */
export function Tap({ style, onPressIn, onPressOut, ...rest }: TapProps) {
  const { reducedMotion } = useTheme()
  const pressed = useSharedValue(0)
  const shrink = reducedMotion ? 0 : 1 - motion.pressScale
  const feedback = useAnimatedStyle(() => ({ opacity: 1 - pressed.get() * 0.15, transform: [{ scale: 1 - pressed.get() * shrink }] }))
  const to = (value: number) => pressed.set(reducedMotion ? value : withSpring(value, motion.spring.press))
  return (
    <AnimatedPressable
      accessibilityRole="button"
      onPressIn={(e) => {
        to(1)
        onPressIn?.(e)
      }}
      onPressOut={(e) => {
        to(0)
        onPressOut?.(e)
      }}
      style={[style, feedback]}
      {...rest}
    />
  )
}

type ButtonProps = TapProps & { title: string; variant?: 'primary' | 'ghost' | 'danger' }
export function Button({ title, variant = 'primary', disabled, style, ...rest }: ButtonProps) {
  const { c } = useTheme()
  const look = disabled
    ? { backgroundColor: c.raised, borderColor: c.line, color: c.muted }
    : variant === 'primary'
      ? { backgroundColor: c.signal, borderColor: c.signal, color: c.onSignal }
      : variant === 'danger'
        ? { backgroundColor: 'transparent', borderColor: c.danger, color: c.danger }
        : { backgroundColor: 'transparent', borderColor: c.lineControl, color: c.text }
  return (
    <Tap
      accessibilityLabel={title}
      accessibilityState={{ disabled: !!disabled }}
      disabled={disabled}
      style={[styles.button, { backgroundColor: look.backgroundColor, borderColor: look.borderColor }, style]}
      {...rest}
    >
      <Text style={[typeScale.body, { color: look.color, fontWeight: '600' }]}>{title}</Text>
    </Tap>
  )
}

export function Field({ style, multiline, ...rest }: TextInputProps) {
  const { c } = useTheme()
  return (
    <TextInput
      multiline={multiline}
      placeholderTextColor={c.muted}
      selectionColor={c.signal}
      style={[typeScale.body, styles.field, { borderColor: c.lineControl, backgroundColor: c.raised, color: c.text }, multiline && styles.multiline, style]}
      {...rest}
    />
  )
}

/* ---- surfaces ---- */

type CardProps = { children: ReactNode; style?: StyleProp<ViewStyle>; edge?: 'line' | 'signalLine' | 'warn' }
export function Card({ children, style, edge = 'line' }: CardProps) {
  const { c } = useTheme()
  return <View style={[styles.card, { borderColor: c[edge], backgroundColor: c.panel }, style]}>{children}</View>
}

/** A whole card that opens something. */
export function CardLink({ style, ...rest }: TapProps) {
  const { c } = useTheme()
  return <Tap style={[styles.card, { borderColor: c.line, backgroundColor: c.panel }, style]} {...rest} />
}

/** One number with its name, two to a row. Screen readers get both in one go. */
export function Tile({ label, value, big = false, tone, note, noteTone = 'muted' }: { label: string; value: string | number; big?: boolean; tone?: Tone; note?: string; noteTone?: Tone }) {
  const { c } = useTheme()
  return (
    <View accessible accessibilityLabel={`${label}: ${value}`} accessibilityHint={note} style={[styles.card, styles.tile, { borderColor: c.line, backgroundColor: c.panel }]}>
      <Txt kind="small" tone="muted">{label}</Txt>
      <Txt kind={big ? 'numXl' : 'num'} tone={tone} numberOfLines={1} adjustsFontSizeToFit>
        {value}
      </Txt>
      {note ? <Txt kind="small" tone={noteTone}>{note}</Txt> : null}
    </View>
  )
}

/** Hairline between rows in a list or log. */
export function Row({ children }: { children: ReactNode }) {
  const { c } = useTheme()
  return <View style={[styles.row, { borderColor: c.line }]}>{children}</View>
}

export const styles = StyleSheet.create({
  screen: { flex: 1, paddingHorizontal: space.gutter },
  content: { gap: space.md, paddingTop: space.lg },
  split: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: space.sm },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: space.md },
  status: { flexDirection: 'row', alignItems: 'center', gap: space.sm - 2 },
  button: { minHeight: hitSize, paddingHorizontal: space.lg, borderRadius: radius.control, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  card: { borderWidth: 1, borderRadius: radius.card, padding: space.lg, gap: space.sm },
  tile: { flexBasis: '47%', flexGrow: 1, gap: space.xs },
  row: { borderBottomWidth: 1, paddingVertical: space.md, gap: space.xs },
  field: { borderWidth: 1, borderRadius: radius.control, minHeight: hitSize, paddingHorizontal: space.md, paddingVertical: 10 },
  multiline: { minHeight: 96, textAlignVertical: 'top' },
})
