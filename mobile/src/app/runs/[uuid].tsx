import { useLocalSearchParams } from 'expo-router'
import { RunScreen } from '../../screens/RunScreen'

export default function RunDetail() {
  const { uuid } = useLocalSearchParams<{ uuid: string }>()
  return <RunScreen uuid={String(uuid)} />
}
