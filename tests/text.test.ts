import assert from 'node:assert/strict'
import test from 'node:test'
import { portions } from '../lib/text.ts'

test('sentences are joined into portions without losing a word', () => {
  assert.deepEqual(portions(['एक दो।', 'तीन।', 'चार पाँच छह।'], 12), ['एक दो। तीन।', 'चार पाँच छह।'])
  const long = 'शब्द '.repeat(50).trim(), out = portions([long, 'अंत।'], 40)
  assert.ok(out.every((x) => x.length <= 40))
  assert.equal(out.join(' ').replace(/\s+/g, ' '), `${long} अंत।`)
})
