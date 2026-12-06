// Build Mire with its full add-ons (bots + owner-rows) in an isolated
// temp directory so `config.local.json` is never polluted, syntax-check all
// plugins, and write them in-place into `~/.hermes/desktop-plugins/`
// (preserving inodes so Hermes Desktop hot-reloads cleanly).
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..')
const hermesHome = path.join(os.homedir(), '.hermes')
const hermesPlugins = path.join(hermesHome, 'desktop-plugins')
const installMirror = path.join(hermesHome, 'mire-install', 'installed', 'desktop-plugins')

function copyInPlace(srcFile, dstFile) {
  fs.mkdirSync(path.dirname(dstFile), { recursive: true })
  fs.writeFileSync(dstFile, fs.readFileSync(srcFile))
}

function checkSyntax(file) {
  execFileSync(process.execPath, ['--check', file], { stdio: 'inherit' })
}

const stage = fs.mkdtempSync(path.join(os.tmpdir(), 'mire-full-'))

try {
  for (const entry of ['build.mjs', 'package.json', 'src']) {
    fs.cpSync(path.join(root, entry), path.join(stage, entry), { recursive: true })
  }

  fs.writeFileSync(path.join(stage, 'config.local.json'), `${JSON.stringify({ addons: ['bots', 'owner-rows'] })}\n`)
  execFileSync(process.execPath, ['build.mjs'], { cwd: stage, stdio: 'inherit' })

  // Remove legacy monograph plugin folder if migrating to Mire so Hermes never loads duplicates.
  const legacyDir = path.join(hermesPlugins, 'monograph')

  if (fs.existsSync(legacyDir)) {
    fs.rmSync(legacyDir, { force: true, recursive: true })
    console.log(`removed   legacy plugin -> ${legacyDir}`)
  }

  const targets = [
    { name: 'mire', src: path.join(stage, 'dist', 'plugin.js') },
    { name: 'bloub-bots', src: path.join(root, 'extras', 'desktop-plugins', 'bloub-bots', 'plugin.js') },
    { name: 'bot-panel', src: path.join(root, 'extras', 'desktop-plugins', 'bot-panel', 'plugin.js') },
    { name: 'session-model-icons', src: path.join(root, 'extras', 'desktop-plugins', 'session-model-icons', 'plugin.js') }
  ]

  for (const { name, src } of targets) {
    checkSyntax(src)
    const dst = path.join(hermesPlugins, name, 'plugin.js')

    copyInPlace(src, dst)

    const mirrorDst = path.join(installMirror, name, 'plugin.js')

    if (fs.existsSync(mirrorDst)) {
      copyInPlace(src, mirrorDst)
    }

    const kb = (fs.statSync(dst).size / 1024).toFixed(1)

    console.log(`installed ${name} -> ${dst} (${kb} KB)`)
  }

  const skinSrc = path.join(root, 'skin', 'mire.yaml')
  const skinDst = path.join(hermesHome, 'skins', 'mire.yaml')

  if (fs.existsSync(skinSrc)) {
    copyInPlace(skinSrc, skinDst)
    console.log(`installed skin -> ${skinDst}`)

    try {
      execFileSync('hermes', ['config', 'set', 'display.skin', 'mire'], { stdio: ['ignore', 'ignore', 'ignore'] })
      console.log('set       display.skin mire')
    } catch {
      // ignore if hermes CLI unavailable
    }
  }

  const pySrc = path.join(root, 'extras', 'plugins', 'session-model-icons', 'dashboard', 'plugin_api.py')
  const pyDst = path.join(os.homedir(), '.hermes', 'plugins', 'session-model-icons', 'dashboard', 'plugin_api.py')

  if (fs.existsSync(pySrc) && fs.existsSync(path.dirname(pyDst))) {
    copyInPlace(pySrc, pyDst)
    console.log(`installed session-model-icons backend -> ${pyDst}`)
  }

  const draftPluginSrc = path.join(root, 'extras', 'plugins', 'draft-cards')
  const draftPluginDst = path.join(os.homedir(), '.hermes', 'plugins', 'draft-cards')

  if (fs.existsSync(draftPluginSrc)) {
    for (const file of ['plugin.yaml', '__init__.py']) {
      copyInPlace(path.join(draftPluginSrc, file), path.join(draftPluginDst, file))
    }

    try {
      execFileSync('hermes', ['plugins', 'enable', 'draft-cards'], { stdio: ['ignore', 'ignore', 'ignore'] })
      console.log('enabled   draft-cards')
    } catch {
      console.log(`installed draft-cards -> ${draftPluginDst}`)
    }
  }

  // Ensure Generative UI support is installed and enabled when the Hermes CLI is available.
  const genuiDir = path.join(os.homedir(), '.hermes', 'plugins', 'hermes-genui')

  try {
    if (fs.existsSync(genuiDir)) {
      execFileSync('hermes', ['plugins', 'enable', 'hermes-genui'], { stdio: ['ignore', 'ignore', 'ignore'] })
      console.log('enabled   generative-ui')
    } else {
      execFileSync('hermes', ['plugins', 'install', 'hermes-genui', '--enable'], { stdio: ['ignore', 'ignore', 'ignore'] })
      console.log('installed generative-ui')
    }
  } catch {
    // Hermes CLI unavailable or offline: desktop plugins above are still installed.
  }
} finally {
  fs.rmSync(stage, { force: true, recursive: true })
}
