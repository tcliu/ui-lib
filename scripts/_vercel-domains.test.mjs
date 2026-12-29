// @vitest-environment node
import { describe, expect, it } from 'vitest'

import { isDomainConflictOutput, projectDomainPath } from './_vercel-domains.mjs'

describe('isDomainConflictOutput', () => {
  it('recognizes domain conflicts from structured codes and domain-specific text', () => {
    expect(
      isDomainConflictOutput(JSON.stringify({ error: { code: 'domain_already_in_use', message: 'taken' } })),
    ).toBe(true)
    expect(
      isDomainConflictOutput('Error: The domain example.com is already in use by another project'),
    ).toBe(true)
    expect(isDomainConflictOutput('Domain example.com is unavailable')).toBe(true)
  })

  it('keeps auth, rate-limit, and transport errors as fatal errors', () => {
    expect(isDomainConflictOutput('Error: Unauthorized')).toBe(false)
    expect(isDomainConflictOutput('Error: token is already expired')).toBe(false)
    expect(isDomainConflictOutput('Error: getaddrinfo ENOTFOUND api.vercel.com')).toBe(false)
    expect(isDomainConflictOutput('Error: Too many requests')).toBe(false)
    expect(
      isDomainConflictOutput(
        JSON.stringify({ error: { code: 'forbidden', message: 'Authentication required' } }),
      ),
    ).toBe(false)
  })
})

describe('projectDomainPath', () => {
  it('encodes project id and domain path segments', () => {
    expect(projectDomainPath('prj/with space', 'app.example.com:443')).toBe(
      '/v9/projects/prj%2Fwith%20space/domains/app.example.com%3A443',
    )
    expect(projectDomainPath('prj_1', 'app.example.com', 'v10')).toBe(
      '/v10/projects/prj_1/domains/app.example.com',
    )
  })
})
