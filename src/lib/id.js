/** Short random ids for comparisons and prompts. */
export function newId(prefix = 'id') {
  let rand = '';
  try {
    const bytes = new Uint8Array(8);
    globalThis.crypto.getRandomValues(bytes);
    rand = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  } catch {
    rand = Math.random().toString(16).slice(2) + Date.now().toString(16);
  }
  return `${prefix}-${rand}`;
}
