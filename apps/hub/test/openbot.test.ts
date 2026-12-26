import assert from 'node:assert/strict';
import { join } from 'node:path';
import { rmSync, writeFileSync } from 'node:fs';
import { test } from 'node:test';
import { openBotAdapter, openBotCli } from '../src/agents/openbot.ts';
import { tempDir } from './helpers.ts';

const agent = { id: 'agent-teste', name: 'Teste' };
const input = { id: 'teste-01', text: 'Ordem de teste', agentId: agent.id, access: 'native' };

test('OpenBot local: CLI simulada lê a ordem pela entrada padrão, confirma o destino e consulta a entrega depois do reinício', async t => {
  const dir = tempDir();
  const db = join(dir, 'local.sqlite');
  const path = join(dir, 'cli.mjs');
  const cli = openBotCli(path);
  let bot = openBotAdapter(cli, db);
  t.after(() => { bot.close(); rmSync(dir, { recursive: true, force: true }); });
  writeFileSync(path, `
    import { readFileSync } from 'node:fs';
    const [cmd, target, arg, flag, key] = process.argv.slice(2);
    const agent = {id:'agent-teste',name:'Teste'};
    if (cmd === 'list') console.log(JSON.stringify({ok:true, agents:[agent]}));
    else if (target !== agent.id) process.exit(1);
    else if (cmd === 'run' && arg === '-' && flag === '--id' && key.startsWith('aioffice-') &&
             readFileSync(0,'utf8') === 'Ordem de teste')
      console.log(JSON.stringify({agent, status:'queued', deliveryId:'entrega-01'}));
    else if (cmd === 'status') console.log(JSON.stringify({agent,id:arg,status:'completed',answer:'senha=privada'}));
  `);
  assert.deepEqual(await bot.list(), [{ ...agent, capabilities: ['queue_next_turn'] }]);
  await assert.rejects(bot.send({ ...input, agentId: 'agent-outro' }));
  await assert.rejects(bot.send({ ...input, access: 'talk' }));
  const receipt = await bot.send(input);
  assert.equal(receipt.status, 'queued');
  bot.close();
  bot = openBotAdapter(cli, db);
  assert.deepEqual(await bot.send(input), receipt);
  await assert.rejects(bot.send({ ...input, text: 'Outra' }));
  assert.deepEqual(await bot.status(input.id), { deliveryId: 'entrega-01', status: 'completed', answer: 'senha=[oculto]' });
});

test('OpenBot local: sem confirmação ou com agente errado não reenvia nem presume sucesso', async () => {
  let runs = 0;
  const bot = openBotAdapter(async args => {
    if (args[0] === 'list') return { ok: true, agents: [agent] };
    runs++;
    return { agent: { id: 'agent-outro' }, status: 'queued', deliveryId: 'entrega-02' };
  }, ':memory:');
  try {
    assert.equal((await bot.send(input)).status, 'unconfirmed');
    assert.equal((await bot.send(input)).status, 'unconfirmed');
    assert.equal(runs, 1);
  } finally { bot.close(); }
});
