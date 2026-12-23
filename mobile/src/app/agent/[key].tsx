import { useLocalSearchParams } from 'expo-router'
import { AgentScreen } from '../../screens/AgentScreen'

export default function Agent() {
  const { key } = useLocalSearchParams<{ key: string }>()
  return <AgentScreen agentKey={String(key)} />
}
