import {randomBytes, scryptSync, createCipheriv, createDecipheriv} from 'node:crypto';

const aad = Buffer.from('LicitLens collector transfer v1');
const tokenPattern = /^lc_[A-Za-z0-9_-]{43}$/;
export function encryptTransfer(token, password) {
  if (!tokenPattern.test(token)) throw Error('Credencial no valida.');
  if (password.length < 20 || password.length > 1024) throw Error('Usa una frase privada de 20 a 1024 caracteres.');
  const salt = randomBytes(16), iv = randomBytes(12);
  const key = scryptSync(password, salt, 32);
  try {
    const cipher = createCipheriv('aes-256-gcm', key, iv);
    cipher.setAAD(aad);
    const data = Buffer.concat([cipher.update(token, 'utf8'), cipher.final()]);
    return JSON.stringify({version:1, salt:salt.toString('base64'), iv:iv.toString('base64'),
      tag:cipher.getAuthTag().toString('base64'), data:data.toString('base64')});
  } finally { key.fill(0); }
}
export function decryptTransfer(text, password) {
  try {
    if (Buffer.byteLength(text) > 4096 || password.length > 1024) throw Error();
    const e = JSON.parse(text);
    const decode = (name, length) => {
      if (typeof e[name] !== 'string') throw Error();
      const bytes = Buffer.from(e[name], 'base64');
      if (bytes.length !== length || bytes.toString('base64') !== e[name]) throw Error();
      return bytes;
    };
    if (e.version !== 1) throw Error();
    const salt = decode('salt', 16), iv = decode('iv', 12), tag = decode('tag', 16), data = decode('data', 46);
    const key = scryptSync(password, salt, 32);
    try {
      const decipher = createDecipheriv('aes-256-gcm', key, iv);
      decipher.setAAD(aad); decipher.setAuthTag(tag);
      const token = Buffer.concat([decipher.update(data), decipher.final()]).toString('utf8');
      if (!tokenPattern.test(token)) throw Error();
      return token;
    } finally { key.fill(0); }
  } catch { throw Error('No se pudo abrir la transferencia: frase incorrecta o archivo alterado.'); }
}
