/**
 * The one Node function that the Challenge tests use. This lab installs no Node type package,
 * so the test files declare what they need here.
 */
declare module 'node:fs' {
  export function readFileSync(path: URL): Uint8Array;
  export function readFileSync(path: URL, encoding: 'utf8'): string;
}
