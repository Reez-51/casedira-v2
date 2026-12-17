// Run with: npm test
// Who works on a case (GET /cases/{id}: `lead` + `assignees`) and the rule for showing the add/change
// controls: "a paralegal assigned to the case, or a supervisor with edit_cases AND view_all_cases".
import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { createHttpClient } from '../src/http/client.ts'
import { ApiError } from '../src/http/errors.ts'
import { caseWriteAccess, createCaseTeamApi, parseTeam } from '../src/services/caseTeam.ts'

const CASE_ID = '4c7e0a1b-2d3f-4a5b-8c6d-7e8f9a0b1c2d'
const LEAD = { id: 'lead-1', full_name: 'Obi Lead', role: 'lead' }
const SUPPORT = { id: 'sup-1', full_name: null, role: 'support' }

describe('parseTeam', () => {
  it('reads the assignees, lead first, and keeps a hidden name as null', () => {
    assert.deepEqual(parseTeam({ case: { lead: { id: 'lead-1', full_name: 'Obi Lead' }, assignees: [LEAD, SUPPORT] } }), [
      { id: 'lead-1', fullName: 'Obi Lead', role: 'lead' },
      { id: 'sup-1', fullName: null, role: 'support' },
    ])
  })

  it('adds the lead when the list leaves them out, and never lists anybody twice', () => {
    const team = parseTeam({ case: { lead: { id: 'lead-1', full_name: 'Obi Lead' }, assignees: [SUPPORT, LEAD] } })
    assert.deepEqual(team.map((m) => m.id), ['sup-1', 'lead-1'])
    assert.deepEqual(parseTeam({ case: { lead: { id: 'lead-1', full_name: 'Obi Lead' }, assignees: [] } }).map((m) => m.id), ['lead-1'])
  })

  it('a case with nobody assigned is an empty team, not an error', () => {
    assert.deepEqual(parseTeam({ case: { lead: null, assignees: [] } }), [])
  })

  it('an answer without a case is invalid', () => {
    assert.throws(() => parseTeam({}), (e: ApiError) => e.code === 'INVALID_RESPONSE')
  })
})

describe('the api', () => {
  it('GET /cases/{id}', async () => {
    const urls: string[] = []
    const fetch = async (url: string) => {
      urls.push(url)
      return new Response(JSON.stringify({ success: true, data: { case: { lead: null, assignees: [LEAD] } } }))
    }
    const api = createCaseTeamApi(createHttpClient({ baseUrl: 'https://api.example.test/api/v1', fetch, sleep: async () => {} }))
    assert.deepEqual((await api.get(CASE_ID)).map((m) => m.id), ['lead-1'])
    assert.equal(urls[0], `https://api.example.test/api/v1/cases/${CASE_ID}`)
  })
})

describe('caseWriteAccess', () => {
  const team = parseTeam({ case: { lead: null, assignees: [LEAD, SUPPORT] } })

  it('a supervisor who may edit every case is allowed, without waiting for the team', () => {
    assert.equal(caseWriteAccess({ mayEditEveryCase: true, userId: 'x', team: null, teamFailed: false }), 'allowed')
  })
  it('an assigned person is allowed; anybody else is denied', () => {
    assert.equal(caseWriteAccess({ mayEditEveryCase: false, userId: 'sup-1', team, teamFailed: false }), 'allowed')
    assert.equal(caseWriteAccess({ mayEditEveryCase: false, userId: 'stranger', team, teamFailed: false }), 'denied')
    assert.equal(caseWriteAccess({ mayEditEveryCase: false, userId: null, team, teamFailed: false }), 'denied')
  })
  it('while the team is loading it is "checking"; if it cannot be read the controls stay (the server decides and says 403)', () => {
    assert.equal(caseWriteAccess({ mayEditEveryCase: false, userId: 'x', team: null, teamFailed: false }), 'checking')
    assert.equal(caseWriteAccess({ mayEditEveryCase: false, userId: 'x', team: null, teamFailed: true }), 'unknown')
  })
})
