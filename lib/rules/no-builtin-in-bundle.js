import process from 'process'

const BUILTIN =
  /^node:|^(assert|async_hooks|buffer|child_process|cluster|console|constants|crypto|dgram|diagnostics_channel|dns|domain|events|fs|http|http2|https|inspector|module|net|os|path|perf_hooks|process|punycode|querystring|readline|repl|stream|string_decoder|sys|timers|tls|trace_events|tty|url|util|v8|vm|wasi|worker_threads|zlib)(\/.*)?$/

export const noBuiltinInBundle = {
  meta: {
    name: 'qvac/no-builtin-in-bundle',
    description: 'Files a bundler without built-ins ships import no built-in, and only each other.',
    defaultOptions: [{ files: [] }]
  },
  create(context) {
    const { files } = context.options[0]
    const file = repoPath(context.filePath ?? '')
    if (!bundled(file, files)) {
      return {}
    }

    const check = (node, source) => {
      if (source?.type !== 'Literal' || typeof source.value !== 'string') return

      const message = crossing(file, source.value, files)
      if (message) {
        context.report({ node, message })
      }
    }
    const value = (node) => {
      if (node.importKind !== 'type' && node.exportKind !== 'type') {
        check(node, node.source)
      }
    }

    return {
      ImportDeclaration: value,
      ExportNamedDeclaration: value,
      ExportAllDeclaration: value,
      ImportExpression: (node) => check(node, node.source),
      CallExpression(node) {
        if (node.callee.type === 'Identifier' && node.callee.name === 'require') {
          check(node, node.arguments[0])
        }
      }
    }
  }
}

function crossing(file, specifier, files) {
  if (BUILTIN.test(specifier)) {
    return `'${specifier}' is a built-in module; a bundle for React Native or the browser has none.`
  }

  if (specifier.startsWith('.') && !bundled(resolve(file, specifier), files)) {
    return `'${specifier}' is outside the bundled files; list it in files, or import only bundled files.`
  }

  if (specifier.startsWith('#') && !bundled(specifier, files)) {
    return `'${specifier}' is mapped by the package manifest, which this rule does not read; list it in files when its target is bundled.`
  }

  return null
}

// Entries relative to the cwd; a trailing slash covers the directory. Nothing listed, nothing checked.
function bundled(file, files) {
  return files.some((entry) => (entry.endsWith('/') ? file.startsWith(entry) : file === entry))
}

// lunte resolves its targets from the cwd and hands the rule the absolute path
function repoPath(filePath) {
  const cwd = posix(process.cwd()) + '/'
  const file = posix(filePath)

  return file.startsWith(cwd) ? file.slice(cwd.length) : file
}

function resolve(file, specifier) {
  const segments = file.split('/').slice(0, -1)

  for (const segment of specifier.split('/')) {
    if (segment === '..') {
      segments.pop()
    } else if (segment !== '.' && segment !== '') {
      segments.push(segment)
    }
  }

  return segments.join('/')
}

function posix(path) {
  return path.replaceAll('\\', '/')
}
