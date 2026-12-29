import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

import {
  readPublishConfig,
  rejectionReason,
  resolvePublishRegistry,
  validatePublishRegistry,
} from './check-publish-auth.mjs'

describe('publish auth target', () => {
  it('checks the manifest publishConfig registry over the config registry', () => {
    expect(
      resolvePublishRegistry({
        env: { npm_config_registry: 'http://localhost:4873/' },
        publishConfig: { registry: 'https://registry.npmjs.org/' },
        configRegistry: 'http://localhost:4873/\n',
      }),
    ).toBe('https://registry.npmjs.org/')
  })

  it('lets PUBLISH_REGISTRY declare an explicit --registry', () => {
    expect(
      resolvePublishRegistry({
        env: { PUBLISH_REGISTRY: 'http://localhost:4873/', npm_config_registry: 'http://localhost:4873/' },
        publishConfig: { registry: 'https://registry.npmjs.org/' },
        configRegistry: 'https://registry.npmjs.org/',
      }),
    ).toBe('http://localhost:4873/')
  })

  it('falls back to the exported config registry when the manifest sets none', () => {
    expect(
      resolvePublishRegistry({
        env: { npm_config_registry: ' https://registry.npmjs.org/ ' },
        publishConfig: {},
        configRegistry: 'http://localhost:4873/',
      }),
    ).toBe('https://registry.npmjs.org/')
  })

  it('ignores an empty publishConfig registry and trims the configured value', () => {
    expect(
      resolvePublishRegistry({
        env: {},
        publishConfig: { registry: '  ' },
        configRegistry: ' http://localhost:4873/ \n',
      }),
    ).toBe('http://localhost:4873/')
  })
})

describe('publish config', () => {
  it('returns the manifest publishConfig', () => {
    const root = mkdtempSync(join(tmpdir(), 'publish-auth-'))
    writeFileSync(
      join(root, 'package.json'),
      JSON.stringify({ publishConfig: { registry: 'https://registry.npmjs.org/' } }),
    )
    expect(readPublishConfig(root)).toEqual({ registry: 'https://registry.npmjs.org/' })
  })

  it('fails with the file path when package.json is missing', () => {
    const root = mkdtempSync(join(tmpdir(), 'publish-auth-'))
    expect(() => readPublishConfig(root)).toThrow(new RegExp(`${join(root, 'package.json')}.*ENOENT`))
  })

  it('fails with the file path and parse error when package.json is malformed', () => {
    const root = mkdtempSync(join(tmpdir(), 'publish-auth-'))
    writeFileSync(join(root, 'package.json'), '{')
    expect(() => readPublishConfig(root)).toThrow(/cannot parse .*package\.json/)
  })
})

describe('publish registry validation', () => {
  it('accepts an http(s) registry URL', () => {
    expect(validatePublishRegistry('https://registry.npmjs.org/')).toBe('https://registry.npmjs.org/')
    expect(validatePublishRegistry('http://localhost:4873/')).toBe('http://localhost:4873/')
  })

  it('rejects non-http protocols and shell metacharacters', () => {
    expect(() => validatePublishRegistry('ftp://registry.example.com/')).toThrow(/http\(s\)/)
    expect(() => validatePublishRegistry('https://registry.example.com/;rm -rf')).toThrow(/unsafe|valid URL/)
    expect(() => validatePublishRegistry('https://example.com/$(whoami)')).toThrow(/unsafe/)
  })
})

describe('publish auth rejection message', () => {
  it('surfaces the status line npm printed, not the log tail', () => {
    const error = {
      stderr: [
        'npm error code E401',
        'npm error 401 Unauthorized - GET https://registry.npmjs.org/-/whoami',
        'npm error A complete log of this run can be found in: /tmp/log',
        '',
      ].join('\n'),
    }
    expect(rejectionReason(error)).toBe('401 Unauthorized - GET https://registry.npmjs.org/-/whoami')
  })

  it('falls back to the process error when npm printed nothing', () => {
    expect(rejectionReason({ stderr: '', stdout: '', message: 'spawn npm ENOENT' })).toBe('spawn npm ENOENT')
  })
})
