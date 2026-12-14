// Fails the build if a link promised in a link exchange has gone missing.
// Registry: data/partner-links.json (see its _rule). Runs as `prebuild`, so the
// Coolify deploy (Dockerfile -> npm run build) stops before a broken promise ships.
import { readFileSync, existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const registry = JSON.parse(readFileSync(join(root, 'data/partner-links.json'), 'utf8'))

// Collect every string in a parsed JSON value, so the check doesn't depend on
// which section or field the link sits in.
function strings(v, out = []) {
  if (typeof v === 'string') out.push(v)
  else if (Array.isArray(v)) v.forEach(x => strings(x, out))
  else if (v && typeof v === 'object') Object.values(v).forEach(x => strings(x, out))
  return out
}

const failures = []
for (const link of registry.links) {
  const path = join(root, link.file)
  if (!existsSync(path)) {
    failures.push(`${link.partner}: ${link.file} no longer exists (page ${link.page})`)
    continue
  }
  const text = strings(JSON.parse(readFileSync(path, 'utf8'))).join('\n')
  const tag = `<a href="${link.url}">${link.anchor}</a>`
  if (!text.includes(tag)) {
    failures.push(`${link.partner}: ${link.file} no longer contains ${tag} (page ${link.page})`)
  }
}

if (failures.length) {
  console.error('\nPartner link check FAILED. These links were promised in a link exchange and must stay:\n')
  failures.forEach(f => console.error('  - ' + f))
  console.error('\nRestore them, or ask Pierre (only he can end an agreement). Registry: data/partner-links.json\n')
  process.exit(1)
}
console.log(`Partner link check OK (${registry.links.length} link${registry.links.length === 1 ? '' : 's'}).`)
