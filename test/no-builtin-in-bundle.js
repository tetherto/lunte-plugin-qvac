import test from 'brittle'
import process from 'process'

import { lint } from './helpers/lint.js'

const rule = 'qvac/no-builtin-in-bundle'
const files = ['lib/models/catalog.ts', 'lib/models/constants.ts', 'lib/renderer/']
const lib = [{ files: ['lib/'] }]

test('flags every form of built-in import, with or without the node: prefix', async (t) => {
  const { lines } = await lint(
    `import fs from 'fs'
import { join } from 'node:path'
import { readFile } from 'fs/promises'
export { EventEmitter } from 'events'
export * from 'node:stream/web'
const os = require('os')
const crypto = await import('crypto')
`,
    { rule, filePath: 'lib/a.ts', options: lib }
  )

  t.alike(lines, [1, 2, 3, 4, 5, 6, 7])
})

test('packages, relative files and type-only imports pass', async (t) => {
  const { lines } = await lint(
    `import b4a from 'b4a'
import { x } from './x.ts'
import type { Stats } from 'fs'
export type { Readable } from 'node:stream'
import { encode } from 'compact-encoding'
`,
    { rule, filePath: 'lib/a.ts', options: lib }
  )

  t.alike(lines, [])
})

test('only the listed files and directories are checked; nothing listed, nothing checked', async (t) => {
  const source = "import fs from 'fs'\n"
  const unset = await lint(source, { rule, filePath: 'lib/models/catalog.ts' })
  const skipped = await lint(source, { rule, filePath: 'lib/models/disk.ts', options: [{ files }] })
  const listed = await lint(source, {
    rule,
    filePath: 'lib/models/catalog.ts',
    options: [{ files }]
  })
  const inDir = await lint(source, { rule, filePath: 'lib/renderer/view.ts', options: [{ files }] })
  const absolute = await lint(source, {
    rule,
    filePath: `${process.cwd()}/lib/models/catalog.ts`,
    options: [{ files }]
  })

  t.alike(unset.lines, [])
  t.alike(skipped.lines, [])
  t.alike(listed.lines, [1])
  t.alike(inDir.lines, [1])
  t.alike(absolute.lines, [1])
})

test('a directory entry matches from the cwd, not anywhere in the absolute path', async (t) => {
  const source = "import fs from 'fs'\n"
  const options = [{ files: ['src/'] }]
  const above = await lint(source, { rule, filePath: '/home/me/src/app/scripts/build.ts', options })
  const under = await lint(source, { rule, filePath: `${process.cwd()}/src/app.ts`, options })

  t.alike(above.lines, [])
  t.alike(under.lines, [1])
})

test('a # import is flagged unless the specifier is listed', async (t) => {
  const source = "import { lookup } from '#dns'\nimport { fetch } from '#fetch'\n"
  const flagged = await lint(source, {
    rule,
    filePath: 'lib/models/catalog.ts',
    options: [{ files }]
  })
  const listed = await lint(source, {
    rule,
    filePath: 'lib/models/catalog.ts',
    options: [{ files: [...files, '#fetch'] }]
  })

  t.alike(flagged.lines, [1, 2])
  t.alike(listed.lines, [1])
})

test('a listed file imports relative files only from the list', async (t) => {
  const { lines, diagnostics } = await lint(
    `import { MODELS } from './constants.ts'
import { exists } from './disk.ts'
import { view } from '../renderer/view.ts'
import { log } from '../log.ts'
`,
    { rule, filePath: 'lib/models/catalog.ts', options: [{ files }] }
  )

  t.alike(lines, [2, 4])
  t.ok(diagnostics[0]?.message.includes("'./disk.ts' is outside the bundled files"))
})
