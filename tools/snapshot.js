#!/usr/bin/env node

/**
 * snapshot.js — формирует JSON-снимок структуры проекта.
 *
 * Проходит рекурсивно по директории, собирает файлы и поддиректории,
 * контент файлов экранируется (base64) чтобы не ломать JSON-структуру.
 *
 * Формат вывода:
 * {
 *   "type": "directory",
 *   "content": [
 *     { "type": "file", "path": "src/core/types.ts", "content": "base64..." },
 *     { "type": "directory", "path": "src/components", "content": [...] }
 *   ]
 * }
 *
 * Пропускает: node_modules, dist, coverage, .git, .gigacode, bugs, docs
 */

import { readdir, stat, readFile } from 'node:fs/promises'
import { join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = fileURLToPath(new URL('.', import.meta.url))
const PROJECT_ROOT = join(__dirname, '..')

/** Директории, которые всегда пропускаем. */
const SKIP_DIRS = new Set([
  'node_modules',
  'dist',
  'dist-ssr',
  'coverage',
  '.git',
  '.gigacode',
  'bugs',
  'docs',
  'src-tauri',
])

/** Расширения файлов, которые включаем. */
const INCLUDE_EXTS = new Set([
  '.ts', '.js', '.vue', '.json', '.html', '.css',
  '.md', '.toml', '.yml', '.yaml', '.sh',
])

/**
 * Рекурсивно обходит директорию и формирует дерево.
 */
async function buildTree(dirPath, relativePath = '') {
  const entries = await readdir(dirPath)
  const content = []

  for (const name of entries.sort()) {
    const fullPath = join(dirPath, name)
    const relPath = relativePath ? `${relativePath}/${name}` : name
    const statResult = await stat(fullPath)

    if (statResult.isDirectory()) {
      if (SKIP_DIRS.has(name)) continue

      const child = await buildTree(fullPath, relPath)
      if (child.content.length > 0) {
        content.push({
          type: 'directory',
          path: relPath,
          content: child.content,
        })
      }
    } else {
      const ext = name.includes('.') ? `.${name.split('.').pop()}` : ''
      if (!INCLUDE_EXTS.has(ext)) continue

      const raw = await readFile(fullPath)
      // Base64 — надёжное экранирование: не ломает JSON, работает с бинарниками
      content.push({
        type: 'file',
        path: relPath,
        content: raw.toString('base64'),
      })
    }
  }

  return { type: 'directory', path: relativePath, content }
}

/**
 * Записывает снимок в файл.
 */
async function main() {
  const outputFile = process.argv[2] || 'snapshot.json'
  const outputPath = join(PROJECT_ROOT, outputFile)

  console.error(`Сканирую проект в ${PROJECT_ROOT}...`)
  const tree = await buildTree(PROJECT_ROOT)

  // Сбрасываем пустой path на корень
  tree.path = ''

  const json = JSON.stringify(tree, null, 2)
  await writeFile(outputPath, json, 'utf-8')

  // Статистика
  let fileCount = 0
  let dirCount = 0
  function count(node) {
    if (node.type === 'file') { fileCount++ ; return }
    dirCount++
    if (Array.isArray(node.content)) node.content.forEach(count)
  }
  count(tree)

  console.error(`✓ Снимок: ${outputPath}`)
  console.error(`  Файлов: ${fileCount}`)
  console.error(`  Директорий: ${dirCount}`)
  console.error(`  Размер: ${(json.length / 1024).toFixed(1)} КБ`)
}

import { writeFile } from 'node:fs/promises'

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
