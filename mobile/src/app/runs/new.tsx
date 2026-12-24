import { useLocalSearchParams } from 'expo-router'
import { NewRunScreen } from '../../screens/NewRunScreen'

export default function NewRun() {
  const { department } = useLocalSearchParams<{ department?: string }>()
  return <NewRunScreen department={department} />
}
