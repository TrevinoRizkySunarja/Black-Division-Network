/** For the tests of a department's section: the whole portal at one address, as a person with a level. */
import { configure, render } from '@testing-library/react'
import { MemoryRouter, Route as Path, Routes, useLocation } from 'react-router'
import PortalApp from '../../../PortalApp'

export { everywhere, withLevels } from '../fixtures'

// A whole portal page with lazy parts can take longer than the usual second on a busy computer.
configure({ asyncUtilTimeout: 5_000 })

const Where = () => { const { pathname, search } = useLocation(); return <output data-testid="url">{pathname + search}</output> }

export const renderPortal = (at: string) =>
  render(
    <MemoryRouter initialEntries={[at]}>
      <Routes>
        <Path path="/portal/*" element={<PortalApp />} />
        <Path path="*" element={<p>website</p>} />
      </Routes>
      <Where />
    </MemoryRouter>,
  )
