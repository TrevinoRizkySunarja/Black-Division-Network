import type { ReactNode } from 'react'
import { Pressable, StyleSheet, Text, View, type PressableProps } from 'react-native'
import { useTheme } from '../lib/theme'

export function Screen({ children }: { children: ReactNode }) {
  const { c } = useTheme()
  return <View style={[styles.screen, { backgroundColor: c.ink }]}>{children}</View>
}

export function Label({ children }: { children: ReactNode }) {
  const { c } = useTheme()
  return (
    <Text style={[styles.label, { color: c.muted }]}>
      <Text style={{ color: c.signal }}>{'// '}</Text>
      {children}
    </Text>
  )
}

type ButtonProps = PressableProps & { title: string; variant?: 'primary' | 'ghost' | 'danger' }
export function Button({ title, variant = 'primary', disabled, style, ...rest }: ButtonProps) {
  const { c } = useTheme()
  const look =
    variant === 'primary'
      ? { backgroundColor: c.signal, borderColor: c.signal, color: c.onSignal }
      : variant === 'danger'
        ? { backgroundColor: 'transparent', borderColor: c.danger, color: c.danger }
        : { backgroundColor: 'transparent', borderColor: c.line, color: c.text }
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityState={{ disabled: !!disabled }}
      disabled={disabled}
      style={(state) => [styles.button, { backgroundColor: look.backgroundColor, borderColor: look.borderColor, opacity: disabled ? 0.5 : state.pressed ? 0.85 : 1 }, typeof style === 'function' ? style(state) : style]}
      {...rest}
    >
      <Text style={[styles.buttonText, { color: look.color }]}>{title}</Text>
    </Pressable>
  )
}

export const styles = StyleSheet.create({
  screen: { flex: 1, padding: 16 },
  label: { fontFamily: 'monospace', fontSize: 11, letterSpacing: 2, textTransform: 'uppercase' },
  button: { minHeight: 44, paddingHorizontal: 16, borderRadius: 6, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  buttonText: { fontWeight: '700', letterSpacing: 0.5, textTransform: 'uppercase', fontSize: 13 },
  card: { borderWidth: 1, borderRadius: 10, padding: 16, gap: 10 },
  input: { borderWidth: 1, borderRadius: 6, paddingHorizontal: 12, paddingVertical: 10, fontSize: 15 },
})
