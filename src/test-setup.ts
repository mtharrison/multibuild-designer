// Shared test setup for bun:test (runs before test files)
if (typeof globalThis.crypto === 'undefined') {
  // Ensure crypto.randomUUID exists in all test runtimes
  Object.defineProperty(globalThis, 'crypto', {
    value: {
      randomUUID: () =>
        'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
          const r = (Math.random() * 16) | 0;
          const v = c === 'x' ? r : (r & 0x3) | 0x8;
          return v.toString(16);
        }),
    },
  });
}
