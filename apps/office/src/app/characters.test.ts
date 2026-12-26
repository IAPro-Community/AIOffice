import { describe, expect, it } from 'vitest';
import { appearanceFromSeed } from '@aioffice/client/src/art/character/appearance.ts';
import type { AgentSnapshot } from '@aioffice3/protocol';
import { readBuilding, withCharacters } from './building.ts';
import { changedParts, characterOf, dress, handedOver, nameProblem, readCharacters, withCharacter, type Character } from './characters.ts';

const agent = (id: string, name: string, projectId = 'p1', more: Partial<AgentSnapshot> = {}): AgentSnapshot => ({ id, name, projectId, projectName: projectId, status: 'idle', appearanceSeed: 7, statusSince: 1, ...more }) as AgentSnapshot;
const lia: Character = { id: 'c_1', project: 'p1', owner: 'a', name: 'Lia', seed: 42, parts: { hairStyle: 'afro' }, at: 5 };

describe('personagens gravados', () => {
  it('descarta o que veio fora do formato', () => {
    expect(readCharacters(undefined)).toEqual([]);
    expect(readCharacters([lia, lia, { ...lia, id: 'c_2', name: '' }, { ...lia, id: 'c_3', parts: { hairStyle: 'peruca' } }, { ...lia, id: 'c_4', seed: -1 }, null, 'x'])).toEqual([lia]);
  });
  it('vão e voltam com o prédio, e prédio sem personagem fica como era', () => {
    const plain = readBuilding({ schemaVersion: 1, name: 'P', floors: [{ id: 'f1', name: 'Um', officeId: 'o1' }], pins: {}, waitInReception: true });
    if (!plain) throw new Error('prédio de teste não leu');
    expect('characters' in plain).toBe(false);
    const full = withCharacters(plain, [lia]);
    expect(readBuilding(JSON.parse(JSON.stringify(full)))).toEqual(full);
    expect(withCharacters(full, [])).toEqual(plain);
  });
});

describe('nome', () => {
  const others = [agent('a', 'Caio'), agent('b', 'Rui', 'p2')];
  it('recusa vazio e nome de quem está no escritório', () => {
    expect(nameProblem([], others, others[0], '  ')).toMatch(/Dê um nome/);
    expect(nameProblem([], others, others[0], 'rui')).toMatch(/já está no escritório, em p2/);
    expect(nameProblem([], others, others[0], 'Caio')).toBeNull();
  });
  it('recusa o nome guardado de um personagem que saiu', () => expect(nameProblem([{ ...lia, owner: 'z' }], others, others[1], 'lia')).toMatch(/já é um personagem/));
  it('o nome de sorteio de quem foi renomeado fica livre', () => expect(nameProblem([lia], others, others[1], 'Caio')).toBeNull());
});

describe('vestir', () => {
  it('troca nome e aparência só de quem tem personagem', () => {
    const list = [agent('a', 'Caio'), agent('b', 'Rui')], out = dress(list, [lia]);
    expect(out[0]).toMatchObject({ id: 'a', name: 'Lia', given: 'Caio', appearanceSeed: 42, parts: { hairStyle: 'afro' }, character: 'custom:c_1' });
    expect(out[1]).toBe(list[1]);
    expect(dress(list, undefined)).toBe(list);
  });
  it('grava, troca mantendo a identidade e volta ao sorteio', () => {
    const a = agent('a', 'Caio'), one = withCharacter([], a, { name: 'Lia', seed: 1 }, 'c_9', 1), two = withCharacter(one, a, { name: 'Bia', seed: 2, parts: {} }, 'c_0', 2);
    expect(two).toEqual([{ id: 'c_9', project: 'p1', owner: 'a', name: 'Bia', seed: 2, at: 2 }]);
    expect(characterOf(two, 'a')?.name).toBe('Bia');
    expect(withCharacter(two, a, null, 'x', 3)).toEqual([]);
  });
  it('só guarda as peças diferentes do sorteio', () => {
    const base = appearanceFromSeed(42);
    expect(changedParts(base, { ...base })).toEqual({});
    expect(changedParts(base, { ...base, accessory: base.accessory === 'cap' ? 'glasses' : 'cap' })).toEqual({ accessory: base.accessory === 'cap' ? 'glasses' : 'cap' });
  });
});

describe('próxima sessão do projeto', () => {
  const next = agent('n', 'Rui');
  it('herda quando o dono saiu', () => expect(handedOver([lia], [next], () => true)[0]).toMatchObject({ id: 'c_1', owner: 'n', name: 'Lia' }));
  it('não herda enquanto o dono pode voltar, nem de outro projeto, nem quem já estava ao lado', () => {
    const list = [lia];
    expect(handedOver(list, [next], () => false)).toBe(list);
    expect(handedOver(list, [agent('n', 'Rui', 'p2')], () => true)).toBe(list);
    expect(handedOver(list, [next], () => true, () => true)).toBe(list);
    expect(handedOver(list, [agent('a', 'Caio'), next], () => true)).toBe(list);
  });
  it('dois personagens não caem na mesma sessão', () => {
    const out = handedOver([lia, { ...lia, id: 'c_2', owner: 'b', name: 'Bia', at: 9 }], [next], () => true);
    expect(out.filter((c) => c.owner === 'n').map((c) => c.name)).toEqual(['Bia']);
  });
});
