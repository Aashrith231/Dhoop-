// A single origin for the app and its planner in a short-lived workshop account.
import { readFile } from 'node:fs/promises'
import { extname } from 'node:path'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const planner = require('./planner.cjs')
const assets = new Set(require('./files.json'))
const types = {
  '.css': 'text/css',
  '.js': 'text/javascript',
  '.html': 'text/html; charset=utf-8',
  '.woff2': 'font/woff2',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
}

export async function handler(event) {
  if (event.source === 'aws.events') return planner.scheduled()
  const method = event.requestContext?.http?.method
  const path = event.rawPath
  if (path === '/api/planner' && method === 'POST') return planner.handler(event)
  const file = path === '/' ? 'index.html' : path?.slice(1)
  if (method !== 'GET' || !assets.has(file)) return { statusCode: 404, body: 'Not found' }
  const data = await readFile(new URL('./site/' + file, import.meta.url))
  return {
    statusCode: 200,
    headers: {
      'content-type': types[extname(file)],
      'cache-control': file === 'index.html' ? 'no-cache' : 'public, max-age=3600',
      'x-content-type-options': 'nosniff',
      'referrer-policy': 'no-referrer',
    },
    isBase64Encoded: true,
    body: data.toString('base64'),
  }
}
