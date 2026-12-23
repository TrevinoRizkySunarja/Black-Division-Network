import * as Haptics from 'expo-haptics'

/** Felt only after the server accepted the decision. A phone without a vibration motor just stays still. */
export function decisionHaptic(kind: 'approve' | 'reject') {
  const { Success, Warning } = Haptics.NotificationFeedbackType
  Haptics.notificationAsync(kind === 'approve' ? Success : Warning).catch(() => undefined)
}
