import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

const headerSource = await readFile(
    new URL('../../src/components/Header/index.vue', import.meta.url),
    'utf8',
);

test('removes the header submit action while keeping validation', () => {
    assert.doesNotMatch(headerSource, /:title="\$\$\('btn-commit'\)"/);
    assert.doesNotMatch(headerSource, /@click="onCommitSample"/);
    assert.match(headerSource, /:title="\$\$\('btn-submit'\)"/);
    assert.match(headerSource, /@click="onValidate"/);
});
