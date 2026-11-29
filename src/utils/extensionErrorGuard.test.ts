import test from 'node:test';
import assert from 'node:assert/strict';
import { extractRejectionDetails, isBrowserExtensionError } from './extensionErrorGuard';

test('detects MetaMask chrome-extension errors', () => {
  assert.equal(
    isBrowserExtensionError({
      message: 'i: Failed to connect to MetaMask',
      stack: 'i: Failed to connect to MetaMask\n    at Object.connect (chrome-extension://nkbihfbeogaeaoehlefnkodbefgpgknn/scripts/inpage.js:9:6166)',
    }),
    true,
  );
});

test('extracts custom MetaMask object rejections cleanly', () => {
  const details = extractRejectionDetails({
    toString: () => 'i: Failed to connect to MetaMask',
  });
  assert.equal(isBrowserExtensionError(details), true);
});

test('detects generic browser extension script errors', () => {
  assert.equal(
    isBrowserExtensionError({
      filename: 'chrome-extension://abcdefghijklmnop/content.js',
      message: 'Extension context invalidated',
    }),
    true,
  );
  assert.equal(
    isBrowserExtensionError({
      filename: 'moz-extension://1234/inpage.js',
      message: 'Provider error',
    }),
    true,
  );
});

test('never suppresses genuine application errors', () => {
  assert.equal(
    isBrowserExtensionError({
      filename: 'http://localhost:3000/src/App.tsx',
      message: 'Cannot read properties of undefined',
      stack: 'TypeError: Cannot read properties of undefined\n    at App (http://localhost:3000/src/App.tsx:42:10)',
    }),
    false,
  );
});
