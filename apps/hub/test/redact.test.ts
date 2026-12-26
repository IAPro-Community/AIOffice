import assert from 'node:assert/strict';
import { test } from 'node:test';
import { HIDDEN, clip, oneLine, redact } from '../src/redact.ts';

test('segredos conhecidos somem; o resto do texto fica', () => {
  const secrets: [string, string][] = [
    ['chave sk-ant-api03-AbCdEfGhIjKlMnOpQrStUvWx no texto', 'sk-ant-api03-AbCdEfGhIjKlMnOpQrStUvWx'],
    ['OPENAI=sk-proj-abcdefghijklmnopqrstuvwxyz012345', 'abcdefghijklmnopqrstuvwxyz012345'],
    ['git clone https://ghp_abcdefghijklmnopqrstuvwxyz0123456789@github.com/x/y', 'ghp_abcdefghijklmnopqrstuvwxyz0123456789'],
    ['github_pat_11ABCDEFG0abcdefghijklmnop_qrstuvwxyz', 'github_pat_11ABCDEFG0abcdefghijklmnop_qrstuvwxyz'],
    ['aws AKIAIOSFODNN7EXAMPLE aqui', 'AKIAIOSFODNN7EXAMPLE'],
    ['slack xoxb-1234567890-abcdefghij', 'xoxb-1234567890-abcdefghij'],
    ['Authorization: Bearer abc.def-ghi_jkl123456', 'abc.def-ghi_jkl123456'],
    ['curl -H "X-Api-Key: 9f8e7d6c5b4a" https://api.test', '9f8e7d6c5b4a'],
    ['Cookie: sessao=abc123; outro=def456', 'abc123'],
    ['password = "minha senha longa"', 'minha senha longa'],
    ['{"senha": "tr0ub4dor&3", "usuario": "ana"}', 'tr0ub4dor&3'],
    ['DB_PASSWORD=s3nh4-f0rt3 npm start', 's3nh4-f0rt3'],
    ['client_secret: zYx987wVu654', 'zYx987wVu654'],
    ['postgres://ana:segredo123@db.test:5432/loja', 'segredo123'],
    ['token eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk fim', 'dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk'],
    ['-----BEGIN RSA PRIVATE KEY-----\nMIIEowIBAAKCAQEA1234\n-----END RSA PRIVATE KEY-----', 'MIIEowIBAAKCAQEA1234'],
    ['$ cat .env\nSTRIPE=pk_live_abc123\nPORTA=8080', 'pk_live_abc123'],
  ];
  for (const [input, secret] of secrets) {
    const out = redact(input);
    assert.equal(out.redacted, true, input);
    assert.ok(!out.text.includes(secret), `vazou: ${input} -> ${out.text}`);
    assert.ok(out.text.includes(HIDDEN), input);
  }
  assert.equal(redact('postgres://ana:segredo123@db.test:5432/loja').text, `postgres://ana:${HIDDEN}@db.test:5432/loja`);
  assert.match(redact('{"senha": "x1y2z3", "usuario": "ana"}').text, /"usuario": "ana"/);
});

test('texto comum não é marcado como segredo', () => {
  const plain = [
    'Rodei 42 testes, todos passaram.',
    'Usei 1200 tokens nesta resposta.',
    'max_tokens: 4096 e token_count=12',
    'O arquivo src/tokenizer.ts foi alterado.',
    'Abri https://exemplo.test/pagina?x=1 e li o texto.',
    'const total = preco * quantidade;',
    'npm install && npm run build',
  ];
  for (const text of plain) assert.deepEqual(redact(text), { text, redacted: false }, text);
});

test('cortar e alinhar texto', () => {
  assert.equal(clip('abcdef', 10), 'abcdef');
  assert.equal(clip('abcdef', 3), 'abc…');
  // Não parte um emoji ao meio.
  assert.equal(clip('ab😀cd', 3), 'ab…');
  assert.equal(oneLine('  a\n\n b\t c  '), 'a b c');
});

test('oculta argumentos, campos cortados, aspas escapadas e valores de .env em várias linhas', () => {
  for (const text of [
    'comando --password "frase confidencial" --verbose',
    'comando --token confidencial',
    'texto: token=confidencial',
    'TOKEN="dado confidencial sem fechamento',
    '{"password":"aspas \\" e confidencial"}',
    "echo 'APP=confidencial' >> .env.local",
    'cat .env\nVAR="linha 1\nconfidencial"\nOUTRA=confidencial',
  ]) {
    const result = redact(text);
    assert.ok(result.redacted);
    assert.ok(!result.text.includes('confidencial'), text);
  }
});
