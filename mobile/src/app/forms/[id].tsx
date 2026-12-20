import { useLocalSearchParams } from 'expo-router'
import { FormDetailScreen } from '../../screens/FormDetailScreen'

export default function FormDetail() {
  const { id } = useLocalSearchParams<{ id: string }>()
  return <FormDetailScreen id={String(id)} />
}
