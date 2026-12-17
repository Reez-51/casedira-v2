import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  MAX_HISTORY,
  MAX_QUESTION_LENGTH,
  chatReducer,
  historyFor,
  initialChat,
  questionError,
  retryQuestion,
  safeCaseLinks,
  type ChatState,
} from '../src/ai/chat.ts'
import { assistant } from '../src/ai/assistant.ts'
import { AiUnavailableError, unavailableAssistant } from '../src/ai/unavailable.ts'

const ID = '0b8f3c1e-7d2a-4e5b-9c61-3a4d5e6f7a8b'

const run = (events: Parameters<typeof chatReducer>[1][], from: ChatState = initialChat) =>
  events.reduce(chatReducer, from)

test('the assistant the app uses today is the one that is not connected', () => {
  assert.equal(assistant, unavailableAssistant)
  assert.equal(assistant.connected, false)
})

test('the not-connected assistant answers nothing and invents nothing: every call rejects', async () => {
  await assert.rejects(unavailableAssistant.ask('hello', []), AiUnavailableError)
  await assert.rejects(unavailableAssistant.summarizeCase(ID), AiUnavailableError)
  await assert.rejects(unavailableAssistant.insights(), AiUnavailableError)
  assert.equal(new AiUnavailableError().message, 'The AI service is not connected yet.')
})

test('a question and its answer are appended in order and the box is free again', () => {
  const s = run([{ type: 'asked', question: 'What is overdue?' }])
  assert.equal(s.pending, true)
  assert.deepEqual(s.entries.map((e) => [e.role, e.text]), [['user', 'What is overdue?']])

  const done = chatReducer(s, { type: 'answered', answer: { text: 'Two tasks.', cases: [{ id: ID }] } })
  assert.equal(done.pending, false)
  assert.deepEqual(done.entries.map((e) => e.role), ['user', 'assistant'])
  assert.deepEqual(done.entries[1].cases, [{ id: ID }])
  assert.equal(new Set(done.entries.map((e) => e.id)).size, 2) // ids never repeat
})

test('a second question while one is waiting is ignored, and a stray answer is dropped', () => {
  const waiting = run([{ type: 'asked', question: 'one' }])
  assert.equal(chatReducer(waiting, { type: 'asked', question: 'two' }), waiting)
  assert.equal(chatReducer(initialChat, { type: 'answered', answer: { text: 'unasked' } }), initialChat)
  assert.equal(chatReducer(initialChat, { type: 'failed', message: 'x', question: 'q' }), initialChat)
})

test('a failure keeps the question, and "retry" asks it again without duplicating it', () => {
  const failed = run([
    { type: 'asked', question: 'Summarise my urgent cases.' },
    { type: 'failed', message: 'No answer.', question: 'Summarise my urgent cases.' },
  ])
  assert.equal(failed.pending, false)
  assert.deepEqual(failed.entries.map((e) => e.role), ['user', 'error'])
  assert.equal(retryQuestion(failed.entries), 'Summarise my urgent cases.')

  const again = chatReducer(failed, { type: 'retry' })
  assert.equal(again.pending, true)
  assert.deepEqual(again.entries.map((e) => e.role), ['user'])

  // nothing to retry when the last entry is not an error
  assert.equal(chatReducer(initialChat, { type: 'retry' }), initialChat)
  assert.equal(retryQuestion(again.entries), null)
})

test('clearing empties the conversation and never reuses an id', () => {
  const s = run([{ type: 'asked', question: 'a' }, { type: 'answered', answer: { text: 'b' } }])
  const cleared = chatReducer(s, { type: 'cleared' })
  assert.deepEqual(cleared.entries, [])
  assert.equal(cleared.pending, false)
  assert.ok(cleared.nextId >= s.nextId)
})

test('questionError: empty, spaces only, too long', () => {
  assert.equal(questionError(''), 'Type a question first.')
  assert.equal(questionError('   \n '), 'Type a question first.')
  assert.equal(questionError('ok'), null)
  assert.equal(questionError('x'.repeat(MAX_QUESTION_LENGTH)), null)
  assert.match(questionError('x'.repeat(MAX_QUESTION_LENGTH + 1)) ?? '', /under 1000 characters/)
})

test('historyFor sends only real turns (no errors), the last few', () => {
  const entries = Array.from({ length: 10 }, (_, i) => ({
    id: i,
    role: i % 2 === 0 ? ('user' as const) : ('assistant' as const),
    text: `m${i}`,
  }))
  const withError = [...entries, { id: 99, role: 'error' as const, text: 'boom', question: 'q' }]
  const history = historyFor(withError)
  assert.equal(history.length, MAX_HISTORY)
  assert.equal(history[history.length - 1].text, 'm9')
  assert.ok(history.every((m) => m.role === 'user' || m.role === 'assistant'))
  assert.deepEqual(historyFor([]), [])
})

test('safeCaseLinks keeps only real ids, once each, at most five', () => {
  const ids = Array.from({ length: 8 }, (_, i) => `0b8f3c1e-7d2a-4e5b-9c61-3a4d5e6f7a8${i}`)
  const links = safeCaseLinks([
    { id: ID, reference: 'NM-1' },
    { id: ID, reference: 'dup' },
    { id: '../../etc/passwd' },
    { id: '<script>alert(1)</script>' },
    { id: 12 as unknown as string },
    ...ids.map((id) => ({ id })),
  ])
  assert.equal(links.length, 5)
  assert.equal(links[0].reference, 'NM-1')
  assert.ok(links.every((l) => /^[0-9a-f-]{36}$/i.test(l.id)))
  assert.deepEqual(safeCaseLinks(undefined), [])
})
