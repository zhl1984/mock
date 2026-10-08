import assert from 'node:assert/strict';
import test from 'node:test';

const messageUtils = await import('../../src/components/Modal/messageUtils.ts');

test('keeps submit validation messages within the limit', () => {
    assert.equal(typeof messageUtils.truncateMessage, 'function');

    const shortMessage = '提交校验通过';
    const exactMessage = '验'.repeat(300);
    const longMessage = '错'.repeat(301);

    assert.equal(messageUtils.truncateMessage(shortMessage, 300), shortMessage);
    assert.equal(messageUtils.truncateMessage(exactMessage, 300), exactMessage);
    assert.equal(messageUtils.truncateMessage(longMessage, 300), `${'错'.repeat(297)}...`);
    assert.equal(messageUtils.truncateMessage(longMessage, 300).length, 300);
});
