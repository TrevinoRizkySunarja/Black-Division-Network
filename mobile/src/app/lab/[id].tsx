import { useLocalSearchParams } from 'expo-router'
import { LabDetailScreen } from '../../screens/LabDetailScreen'

export default function LabDetail() {
  const { id } = useLocalSearchParams<{ id: string }>()
  return <LabDetailScreen id={String(id)} />
}
