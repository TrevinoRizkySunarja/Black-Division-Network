/** Static test build for GitHub Pages (`npm run build:pages`): site and portal on example data, no server. */
import { copyFile, readFile, writeFile } from 'node:fs/promises'
import { build } from 'vite'

process.env.VITE_STATIC_DEMO = '1'
const base = process.env.PAGES_BASE ?? '/Black-Division-Network/'
await build({ base })

const index = new URL('../dist/index.html', import.meta.url)
const html = await readFile(index, 'utf8')
// A test version with example data does not belong in search results.
await writeFile(index, html.replace('</title>', '</title>\n    <meta name="robots" content="noindex" />'))
// Pages has no rewrites: the 404 page is the app itself, so a deep link or a refresh still opens the right screen.
await copyFile(index, new URL('../dist/404.html', import.meta.url))
