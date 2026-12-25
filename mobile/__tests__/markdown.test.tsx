import { render, screen } from '@testing-library/react-native'
import { Markdown } from '../src/screens/Markdown'

it('shows quotes and checklists without the markdown signs', async () => {
  await render(<Markdown source={'> Voorbeeld van het **testmodel**.\n\n- [ ] Vragen zijn gesteld.\n- [x] Map is leeg.\n- Gewoon punt'} />)
  expect(screen.getByText('Voorbeeld van het testmodel.')).toBeTruthy()
  expect(screen.getByText('☐ Vragen zijn gesteld.')).toBeTruthy()
  expect(screen.getByText('☑ Map is leeg.')).toBeTruthy()
  expect(screen.getByText('▸ Gewoon punt')).toBeTruthy()
})
