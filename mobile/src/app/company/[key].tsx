import { useLocalSearchParams } from 'expo-router'
import { DepartmentScreen } from '../../screens/DepartmentScreen'

export default function Department() {
  const { key } = useLocalSearchParams<{ key: string }>()
  return <DepartmentScreen departmentKey={String(key)} />
}
