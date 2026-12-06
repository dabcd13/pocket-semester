import {maxFileBytes, validateState} from './core.js';

const rounds = 600_000;
const encoding = new TextEncoder();
const encode64 = bytes => btoa(Array.from(bytes, byte => String.fromCharCode(byte)).join(''));
const decode64 = text => Uint8Array.from(atob(text), value => value.charCodeAt(0));

async function backupKey(passphrase, salt) {
  if (!globalThis.crypto?.subtle) throw new Error('Open the app over HTTPS or localhost to use encrypted backups.');
  const base = await crypto.subtle.importKey('raw', encoding.encode(passphrase), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({name: 'PBKDF2', hash: 'SHA-256', salt, iterations: rounds},
    base, {name: 'AES-GCM', length: 256}, false, ['encrypt', 'decrypt']);
}

export async function encryptBackup(state, passphrase) {
  if (passphrase.length < 12) throw new Error('Use a backup passphrase with at least 12 characters.');
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const plain = encoding.encode(JSON.stringify(validateState(state)));
  const output = new Uint8Array(await crypto.subtle.encrypt({name: 'AES-GCM', iv}, await backupKey(passphrase, salt), plain));
  const file = JSON.stringify({format: 'pocket-semester', version: 1,
    salt: encode64(salt), iv: encode64(iv), data: encode64(output)});
  if (file.length > maxFileBytes) throw new Error('This backup exceeds 2 MB.');
  return file;
}

export async function decryptBackup(text, passphrase) {
  try {
    if (text.length > maxFileBytes) throw new Error();
    const {format, version, salt, iv, data} = JSON.parse(text);
    if (format !== 'pocket-semester' || version !== 1) throw new Error();
    const nonce = decode64(iv);
    const keySalt = decode64(salt);
    if (nonce.length !== 12 || keySalt.length !== 16 || typeof data !== 'string') throw new Error();
    const plain = await crypto.subtle.decrypt({name: 'AES-GCM', iv: nonce},
      await backupKey(passphrase, keySalt), decode64(data));
    return validateState(JSON.parse(new TextDecoder().decode(plain)));
  } catch {
    throw new Error('Could not open this backup. Check the file and passphrase.');
  }
}
