import test from 'node:test';
import assert from 'node:assert/strict';
import {encryptTransfer, decryptTransfer} from '../scripts/transfer.mjs';
import {runCollector} from '../scripts/run-collector.mjs';

const token = 'lc_'+'a'.repeat(43);
const password = 'frase de prueba sin credenciales reales';
test('transferencia autenticada: recupera la credencial sin incluirla en claro', () => {
  const encrypted = encryptTransfer(token, password);
  assert.equal(encrypted.includes(token), false);
  assert.equal(decryptTransfer(encrypted, password), token);
  assert.notEqual(encryptTransfer(token, password), encrypted);
});
test('rechaza frase incorrecta, contenido alterado, formatos y tamanos invalidos', () => {
  const encrypted = encryptTransfer(token, password);
  assert.throws(() => decryptTransfer(encrypted, 'otra frase larga e incorrecta'));
  for (const field of ['salt','iv','tag','data']) {
    const envelope = JSON.parse(encrypted);
    const bytes = Buffer.from(envelope[field], 'base64'); bytes[0] ^= 1;
    envelope[field] = bytes.toString('base64');
    assert.throws(() => decryptTransfer(JSON.stringify(envelope), password));
  }
  for (const input of ['{}', '{', 'a'.repeat(5000), JSON.stringify({...JSON.parse(encrypted), version:2})]) {
    assert.throws(() => decryptTransfer(input, password));
  }
  assert.throws(() => encryptTransfer(token, 'corta'));
  assert.throws(() => encryptTransfer('invalida', password));
});
test('paquete: valida y carga una pagina con credencial dedicada, sin login', async () => {
  const now = new Date('2026-11-28T17:00:00Z');
  const calls = [];
  const result = await runCollector({now, getToken:async()=>token,
    fetchPage:async()=>({records:[{ocid:'ocds-dgv273-portable-test',compiledRelease:{date:now.toISOString(),
      tender:{datePublished:now.toISOString(),mainProcurementCategory:'services'}}}],hasMore:true}),
    fetchImpl:async(url, options)=>{
      calls.push({url, options});
      return {ok:true, json:async()=>({status:'success', mode:'local_collector'})};
    }});
  assert.equal(result.status, 'success');
  assert.equal(calls.length, 2);
  assert.equal(calls[0].url, 'https://licitacionessoaperu.onrender.com/api/v1/health');
  assert.equal(calls[1].url, 'https://licitacionessoaperu.onrender.com/api/v1/etl/collector');
  assert.equal(calls[1].options.headers.Authorization, 'Bearer '+token);
  assert.equal(JSON.parse(calls[1].options.body).max_pages, 1);
});
