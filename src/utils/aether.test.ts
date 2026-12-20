import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clampText,
  deriveChatTitle,
  estimateTokenCount,
  filterByQuery,
  formatBytes,
  formatCompactNumber,
  isSafeHref,
  isValidId,
  sanitizeDocumentId,
  validateProjectInput,
} from './validation';
import {
  getModelById,
  isAllowedModelId,
  resolveThinkingLevel,
} from '../../server/ai/models';
import { SlidingWindowRateLimiter } from '../../server/security/rateLimiter';

test('isValidId enforces blueprint pattern and length bounds', () => {
  assert.equal(isValidId('chat_123-abc'), true);
  assert.equal(isValidId(''), false);
  assert.equal(isValidId('bad id with spaces'), false);
  assert.equal(isValidId('bad/slash'), false);
  assert.equal(isValidId('a'.repeat(129)), false);
  assert.equal(isValidId('a'.repeat(128)), true);
});

test('sanitizeDocumentId strips disallowed characters safely', () => {
  assert.equal(sanitizeDocumentId('proj: 123/alpha!'), 'proj123alpha');
  assert.equal(sanitizeDocumentId('!!!'), 'item');
});

test('estimateTokenCount returns proportional positive counts', () => {
  assert.equal(estimateTokenCount(''), 0);
  assert.equal(estimateTokenCount('   '), 0);
  assert.equal(estimateTokenCount('Hello world'), 3);
  assert.ok(estimateTokenCount('a'.repeat(400)) === 100);
});

test('deriveChatTitle cleans markdown prefixes and caps length', () => {
  assert.equal(deriveChatTitle('  ## Build an API gateway  '), 'Build an API gateway');
  const long = deriveChatTitle(
    'Design a distributed multi-region caching layer with strong consistency guarantees and observability',
  );
  assert.ok(long.length <= 53);
  assert.ok(long.endsWith('…'));
  assert.equal(deriveChatTitle('   '), 'New Conversation');
});

test('isSafeHref blocks javascript and data URLs', () => {
  assert.equal(isSafeHref('https://example.com/docs'), true);
  assert.equal(isSafeHref('/workspace'), true);
  assert.equal(isSafeHref('#pricing'), true);
  assert.equal(isSafeHref('javascript:alert(1)'), false);
  assert.equal(isSafeHref('data:text/html,<script>alert(1)</script>'), false);
});

test('clampText, formatBytes, formatCompactNumber, and filterByQuery behave deterministically', () => {
  assert.equal(clampText('abcdef', 4), 'abcd');
  assert.equal(formatBytes(512), '512 B');
  assert.equal(formatBytes(2048), '2.0 KB');
  assert.equal(formatCompactNumber(1250), '1.3K');
  const matches = filterByQuery(['API Review', 'Release Notes', 'Billing'], 'api', (x) => x);
  assert.deepEqual(matches, ['API Review']);
});

test('validateProjectInput rejects empty or oversized fields', () => {
  assert.equal(validateProjectInput('', 'desc', 'sys'), 'Project name is required.');
  assert.equal(validateProjectInput('Core', 'desc', 'sys'), null);
  assert.ok(validateProjectInput('x'.repeat(81), '', '') !== null);
});

test('model catalog lookup and thinking level resolution stay safe', () => {
  assert.equal(isAllowedModelId('gemini-helium'), true);
  assert.equal(isAllowedModelId('gpt-99'), false);
  assert.equal(getModelById('unknown-model').id, 'gemini-helium');
  assert.equal(resolveThinkingLevel('gemini-3.5-flash-lite', 'high'), 'minimal');
  assert.equal(resolveThinkingLevel('gemini-helium', 'low'), 'low');
});

test('SlidingWindowRateLimiter enforces request cap and resets after window expires', () => {
  const limiter = new SlidingWindowRateLimiter(2, 1000);
  const first = limiter.check('client-a', 0);
  const second = limiter.check('client-a', 200);
  const blocked = limiter.check('client-a', 400);
  assert.equal(first.allowed, true);
  assert.equal(first.remaining, 1);
  assert.equal(second.allowed, true);
  assert.equal(second.remaining, 0);
  assert.equal(blocked.allowed, false);
  assert.ok(blocked.resetMs > 0);

  const afterWindow = limiter.check('client-a', 1001);
  assert.equal(afterWindow.allowed, true);
  assert.equal(limiter.prune(2500), 1);
});
