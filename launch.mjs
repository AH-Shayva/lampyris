#!/usr/bin/env node

import { spawn, spawnSync } from 'node:child_process'
import { existsSync, statSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = dirname(fileURLToPath(import.meta.url))
process.chdir(root)

const args = process.argv.slice(2)
const isBuild = args.includes('build')
const useSignaling = !args.includes('--no-signaling')
const openBrowser = !args.includes('--no-open')
const isWin = process.platform === 'win32'
const SIGNALING_PORT = 4444

const log = (m) => console.log(`\x1b[36m[lampyris]\x1b[0m ${m}`)
const fail = (m) => {
  console.error(`\x1b[31m[lampyris] ${m}\x1b[0m`)
  process.exit(1)
}

const major = Number(process.versions.node.split('.')[0])
if (major < 18)
  fail(
    `Node.js 18 ou plus est requis (version détectée : ${process.versions.node}` +
      `). Installez-le depuis https://nodejs.org`,
  )
if (!existsSync(join(root, 'package.json')))
  fail(`package.json introuvable dans ${root}. Le lanceur doit rester à la racine du projet.`)

const required = ['vite', 'yjs', 'y-webrtc', 'y-indexeddb']
const missing = required.some((d) => !existsSync(join(root, 'node_modules', d)))
const lock = join(root, 'node_modules', '.package-lock.json')
const stale =
  !existsSync(lock) || statSync(join(root, 'package.json')).mtimeMs > statSync(lock).mtimeMs

if (missing || stale) {
  log('Installation des dépendances (première fois, quelques instants)...')
  const r = spawnSync(isWin ? 'npm.cmd' : 'npm', ['install', '--no-audit', '--no-fund'], {
    stdio: 'inherit',
    shell: isWin,
  })
  if (r.status !== 0)
    fail(
      "L'installation a échoué. Vérifiez votre connexion internet (ou la configuration proxy " +
        'de npm) et relancez.',
    )
} else {
  log('Dépendances déjà installées.')
}

if (isBuild) {
  log('Compilation...')
  const r = spawnSync(
    process.execPath,
    [join(root, 'node_modules', 'vite', 'bin', 'vite.js'), 'build'],
    { stdio: 'inherit' },
  )
  if (r.status !== 0) fail('La compilation a échoué.')
  log(
    'Terminé : le dossier dist/ est prêt à être déployé (GitHub Pages, Netlify, Vercel, IPFS...).',
  )
  process.exit(0)
}

const children = []
const stopAll = () =>
  children.forEach((c) => {
    try {
      c.kill()
    } catch {}
  })
process.on('SIGINT', () => {
  stopAll()
  process.exit(0)
})
process.on('SIGTERM', () => {
  stopAll()
  process.exit(0)
})
process.on('exit', stopAll)

let sigParam = ''
const sigServer = join(root, 'node_modules', 'y-webrtc', 'bin', 'server.js')
if (useSignaling && existsSync(sigServer)) {
  const s = spawn(process.execPath, [sigServer], {
    env: { ...process.env, PORT: String(SIGNALING_PORT) },
    stdio: 'ignore',
  })
  s.on('exit', (code) => {
    if (code)
      log(
        `Serveur de signalisation arrêté (port ${SIGNALING_PORT}` +
          ` déjà utilisé ?). L'app utilisera les serveurs par défaut.`,
      )
  })
  children.push(s)
  sigParam = `#sig=ws://localhost:${SIGNALING_PORT}`
  log(`Serveur de signalisation local sur ws://localhost:${SIGNALING_PORT}`)
}

const vite = spawn(process.execPath, [join(root, 'node_modules', 'vite', 'bin', 'vite.js')], {
  stdio: ['inherit', 'pipe', 'inherit'],
})
children.push(vite)
vite.on('exit', (code) => {
  stopAll()
  process.exit(code ?? 0)
})

let opened = false
vite.stdout.on('data', (buf) => {
  const text = buf.toString()
  process.stdout.write(text)
  if (opened) return
  const m = text.replace(/\x1b\[[0-9;]*m/g, '').match(/https?:\/\/localhost:(\d+)/)
  if (!m) return
  opened = true
  const url = `http://localhost:${m[1]}/${sigParam}`
  log(`Lampyris est prêt : ${url}`)
  log('Ctrl+C pour arrêter.')
  if (!openBrowser) return
  const cmd = isWin
    ? ['cmd', ['/c', 'start', '', url]]
    : process.platform === 'darwin'
      ? ['open', [url]]
      : ['xdg-open', [url]]
  try {
    spawn(cmd[0], cmd[1], { stdio: 'ignore', detached: true })
      .on('error', () => {})
      .unref()
  } catch {}
})
