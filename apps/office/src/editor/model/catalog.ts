// Catálogo: medidas e regras de cada peça. IDs alinhados à proposta do AiOffice Design.
import type { Palette } from './scene.ts';

export type Category = 'trabalho' | 'reuniao' | 'lounge' | 'copa' | 'infra' | 'passagem' | 'parede' | 'luz' | 'decor';
export type Mount = 'floor' | 'rug' | 'top' | 'wall';

export interface CatalogDef {
  id: string;
  name: string;
  cat: Category;
  mount: Mount;
  /** Área em meios-tiles, olhando para +z. */
  size: [number, number];
  /** Largura e altura em metros, para itens de parede. */
  wall?: [number, number];
  /** Altura do centro ao pendurar. */
  hang?: number;
  /** Altura do tampo, se der para apoiar coisas em cima. */
  surface?: number;
  /** Assentos viram para mesas vizinhas. */
  seat?: boolean;
  table?: boolean;
  /** Lugares para descansar (sofá, poltrona, banco), lado a lado. */
  rest?: number;
  /** Passagem: os bonecos atravessam a parede por ela. */
  pass?: boolean;
  /** Elevador ou escada: leva a outro andar. */
  lift?: boolean;
  /** Colunas laterais que barram; o meio da peça fica livre para passar (catraca). */
  lane?: number;
  /** Só em divisória, ou só em parede externa. */
  only?: 'inner' | 'shell';
  /** Pode ir em divisória de vidro. */
  onGlass?: boolean;
  /** Não vira sozinho ao encostar na parede. */
  free?: boolean;
  slot: keyof Palette;
  variants?: { id: string; name: string }[];
  /** Ponto de luz: posição local e força. */
  light?: { x: number; y: number; z: number; power: number };
}

export const CATEGORIES: { id: Category; name: string }[] = [
  { id: 'trabalho', name: 'Trabalho' },
  { id: 'reuniao', name: 'Reunião' },
  { id: 'lounge', name: 'Lounge' },
  { id: 'copa', name: 'Copa' },
  { id: 'infra', name: 'Armários' },
  { id: 'passagem', name: 'Portas e placas' },
  { id: 'parede', name: 'Parede' },
  { id: 'luz', name: 'Luz' },
  { id: 'decor', name: 'Decoração' },
];

const SETUP = [{ id: 'dual', name: '2 monitores' }, { id: 'single', name: '1 monitor' }, { id: 'note', name: 'Notebook' }, { id: 'clean', name: 'Vazia' }];

const list: CatalogDef[] = [
  { id: 'desk_standard', name: 'Mesa de trabalho', cat: 'trabalho', mount: 'floor', size: [4, 2], surface: 0.75, table: true, slot: 'wood', variants: SETUP },
  { id: 'desk_l', name: 'Mesa em L', cat: 'trabalho', mount: 'floor', size: [4, 4], surface: 0.75, table: true, slot: 'wood', variants: SETUP },
  { id: 'desk_standing', name: 'Mesa alta', cat: 'trabalho', mount: 'floor', size: [4, 2], surface: 1.05, table: true, slot: 'wood', variants: SETUP },
  { id: 'chair_ergonomic', name: 'Cadeira ergonômica', cat: 'trabalho', mount: 'floor', size: [2, 2], seat: true, slot: 'fabric' },
  { id: 'chair_gamer', name: 'Cadeira gamer', cat: 'trabalho', mount: 'floor', size: [2, 2], seat: true, slot: 'accent' },
  { id: 'drawer_pedestal', name: 'Gaveteiro', cat: 'trabalho', mount: 'floor', size: [1, 2], surface: 0.62, slot: 'metal' },
  { id: 'reception_desk', name: 'Balcão de recepção', cat: 'trabalho', mount: 'floor', size: [6, 2], surface: 1.05, table: true, slot: 'wood' },

  { id: 'meeting_table_4', name: 'Mesa redonda', cat: 'reuniao', mount: 'floor', size: [3, 3], surface: 0.75, table: true, free: true, slot: 'wood' },
  { id: 'meeting_table_6', name: 'Mesa de reunião', cat: 'reuniao', mount: 'floor', size: [6, 3], surface: 0.75, table: true, free: true, slot: 'wood' },
  { id: 'chair_meeting', name: 'Cadeira concha', cat: 'reuniao', mount: 'floor', size: [2, 2], seat: true, slot: 'fabric' },

  { id: 'sofa_2', name: 'Sofá 2 lugares', cat: 'lounge', mount: 'floor', size: [4, 2], rest: 2, slot: 'fabric' },
  { id: 'sofa_3', name: 'Sofá 3 lugares', cat: 'lounge', mount: 'floor', size: [6, 2], rest: 3, slot: 'fabric' },
  { id: 'armchair', name: 'Poltrona', cat: 'lounge', mount: 'floor', size: [2, 2], rest: 1, slot: 'accent' },
  { id: 'waiting_bench', name: 'Banco de espera', cat: 'lounge', mount: 'floor', size: [4, 1], rest: 3, slot: 'fabric' },
  { id: 'beanbag', name: 'Puff', cat: 'lounge', mount: 'floor', size: [2, 2], rest: 1, free: true, slot: 'accent' },
  { id: 'coffee_table', name: 'Mesa de centro', cat: 'lounge', mount: 'floor', size: [3, 2], surface: 0.4, free: true, slot: 'wood' },
  { id: 'arcade_cabinet', name: 'Fliperama', cat: 'lounge', mount: 'floor', size: [2, 2], slot: 'accent' },
  { id: 'pingpong_table', name: 'Pingue-pongue', cat: 'lounge', mount: 'floor', size: [6, 3], free: true, slot: 'accent' },

  { id: 'kitchen_counter', name: 'Bancada', cat: 'copa', mount: 'floor', size: [4, 2], surface: 0.92, slot: 'wood' },
  { id: 'kitchen_sink', name: 'Bancada com pia', cat: 'copa', mount: 'floor', size: [4, 2], slot: 'wood' },
  { id: 'mini_fridge', name: 'Geladeira', cat: 'copa', mount: 'floor', size: [2, 2], slot: 'metal' },
  { id: 'vending_machine', name: 'Máquina de snacks', cat: 'copa', mount: 'floor', size: [2, 2], slot: 'accent' },
  { id: 'water_cooler', name: 'Bebedouro', cat: 'copa', mount: 'floor', size: [1, 1], slot: 'metal' },
  { id: 'cafe_table', name: 'Mesa bistrô', cat: 'copa', mount: 'floor', size: [2, 2], surface: 0.75, table: true, free: true, slot: 'wood' },
  { id: 'stool', name: 'Banqueta', cat: 'copa', mount: 'floor', size: [1, 1], seat: true, slot: 'accent' },
  { id: 'coffee_machine', name: 'Cafeteira', cat: 'copa', mount: 'top', size: [1, 1], slot: 'metal' },

  { id: 'bookshelf', name: 'Estante', cat: 'infra', mount: 'floor', size: [3, 1], slot: 'wood' },
  { id: 'filing_cabinet', name: 'Arquivo', cat: 'infra', mount: 'floor', size: [2, 1], surface: 1.1, slot: 'metal' },
  { id: 'server_rack', name: 'Rack de servidor', cat: 'infra', mount: 'floor', size: [2, 2], slot: 'metal' },

  { id: 'window_large', name: 'Janela', cat: 'parede', mount: 'wall', size: [4, 1], wall: [2, 1.5], hang: 1.65, slot: 'metal' },
  { id: 'window_wide', name: 'Janelão', cat: 'parede', mount: 'wall', size: [7, 1], wall: [3.5, 1.9], hang: 1.5, slot: 'metal' },
  { id: 'door_standard', name: 'Porta', cat: 'passagem', mount: 'wall', size: [2, 1], wall: [1, 2.2], hang: 1.1, pass: true, onGlass: true, slot: 'wood' },
  { id: 'door_double_glass', name: 'Porta dupla de vidro', cat: 'passagem', mount: 'wall', size: [4, 1], wall: [2, 2.2], hang: 1.1, pass: true, onGlass: true, slot: 'metal' },
  { id: 'arch_opening', name: 'Vão aberto', cat: 'passagem', mount: 'wall', size: [4, 1], wall: [2, 2.3], hang: 1.15, pass: true, onGlass: true, only: 'inner', slot: 'wood' },
  { id: 'elevator_door', name: 'Elevador', cat: 'passagem', mount: 'wall', size: [4, 1], wall: [1.8, 2.4], hang: 1.2, lift: true, only: 'shell', slot: 'metal' },
  { id: 'room_nameplate', name: 'Placa da sala', cat: 'passagem', mount: 'wall', size: [2, 1], wall: [0.9, 0.36], hang: 1.75, onGlass: true, slot: 'accent' },
  { id: 'stairs_portal', name: 'Escada', cat: 'passagem', mount: 'floor', size: [4, 5], lift: true, slot: 'metal' },
  { id: 'lobby_turnstile', name: 'Catraca', cat: 'passagem', mount: 'floor', size: [4, 2], lane: 1, free: true, slot: 'metal' },
  { id: 'floor_directory', name: 'Quadro de andares', cat: 'passagem', mount: 'wall', size: [3, 1], wall: [1.3, 1.5], hang: 1.55, onGlass: true, slot: 'accent' },
  { id: 'corridor_sign', name: 'Placa de corredor', cat: 'passagem', mount: 'wall', size: [3, 1], wall: [1.4, 0.66], hang: 1.7, onGlass: true, slot: 'accent' },
  { id: 'whiteboard_wall', name: 'Quadro branco', cat: 'parede', mount: 'wall', size: [4, 1], wall: [2, 1.1], hang: 1.6, slot: 'metal' },
  { id: 'quota_wall', name: 'Tubos de cota', cat: 'parede', mount: 'wall', size: [5, 1], wall: [2.4, 1.5], hang: 1.8, onGlass: true, slot: 'accent', light: { x: 0, y: 0, z: 0.8, power: 0.8 } },
  { id: 'quota_board', name: 'Quadro de cotas', cat: 'parede', mount: 'wall', size: [3, 1], wall: [1.3, 1.5], hang: 1.7, onGlass: true, slot: 'accent' },
  { id: 'tv_dashboard', name: 'TV', cat: 'parede', mount: 'wall', size: [4, 1], wall: [1.8, 1.05], hang: 1.65, slot: 'metal', variants: [{ id: 'chart', name: 'Gráficos' }, { id: 'code', name: 'Código' }, { id: 'logo', name: 'Minha logo' }] },
  { id: 'wall_shelf', name: 'Prateleira', cat: 'parede', mount: 'wall', size: [3, 1], wall: [1.4, 0.5], hang: 1.75, slot: 'wood' },
  { id: 'wall_clock', name: 'Relógio', cat: 'parede', mount: 'wall', size: [1, 1], wall: [0.5, 0.5], hang: 2.2, slot: 'metal' },
  { id: 'poster', name: 'Quadro pixel art', cat: 'parede', mount: 'wall', size: [2, 1], wall: [1.2, 0.9], hang: 1.7, slot: 'wood', variants: [{ id: 'rio', name: 'Rio' }, { id: 'wave', name: 'Onda' }, { id: 'city-night', name: 'Cidade' }, { id: 'mountains', name: 'Montanhas' }, { id: 'sunflowers', name: 'Girassóis' }, { id: 'cat', name: 'Gato' }] },

  { id: 'floor_lamp', name: 'Luminária de chão', cat: 'luz', mount: 'floor', size: [1, 1], free: true, slot: 'metal', light: { x: 0, y: 1.55, z: 0, power: 1 } },
  { id: 'desk_lamp', name: 'Luminária de mesa', cat: 'luz', mount: 'top', size: [1, 1], slot: 'accent', light: { x: 0, y: 0.42, z: 0.16, power: 0.45 } },
  { id: 'wall_lamp', name: 'Arandela', cat: 'luz', mount: 'wall', size: [1, 1], wall: [0.3, 0.4], hang: 2, slot: 'metal', light: { x: 0, y: 0.1, z: 0.25, power: 0.7 } },
  { id: 'neon_tube', name: 'Tubo de neon', cat: 'luz', mount: 'wall', size: [4, 1], wall: [2, 0.12], hang: 2.45, slot: 'accent', light: { x: 0, y: 0, z: 0.3, power: 0.7 } },

  { id: 'plant_tall', name: 'Planta alta', cat: 'decor', mount: 'floor', size: [2, 2], free: true, slot: 'metal' },
  { id: 'plant_palm', name: 'Palmeira', cat: 'decor', mount: 'floor', size: [2, 2], free: true, slot: 'accent' },
  { id: 'plant_small', name: 'Vasinho', cat: 'decor', mount: 'top', size: [1, 1], slot: 'accent' },
  { id: 'mug', name: 'Caneca', cat: 'decor', mount: 'top', size: [1, 1], slot: 'accent' },
  { id: 'books', name: 'Livros', cat: 'decor', mount: 'top', size: [1, 1], slot: 'accent' },
  { id: 'garden_tree', name: 'Árvore', cat: 'decor', mount: 'floor', size: [3, 3], free: true, slot: 'wood' },
  { id: 'garden_bush', name: 'Moita', cat: 'decor', mount: 'floor', size: [2, 2], free: true, slot: 'accent' },
  { id: 'flower_bed', name: 'Canteiro de flores', cat: 'decor', mount: 'floor', size: [4, 1], free: true, slot: 'accent' },
  { id: 'garden_bench', name: 'Banco de jardim', cat: 'decor', mount: 'floor', size: [4, 1], rest: 2, slot: 'wood' },
  { id: 'parasol_table', name: 'Mesa com guarda-sol', cat: 'decor', mount: 'floor', size: [2, 2], surface: 0.75, table: true, free: true, slot: 'accent' },
  { id: 'rug_rect', name: 'Tapete', cat: 'decor', mount: 'rug', size: [6, 4], slot: 'fabric' },
  { id: 'rug_round', name: 'Tapete redondo', cat: 'decor', mount: 'rug', size: [5, 5], slot: 'accent' },
  { id: 'rug_logo', name: 'Tapete com logo', cat: 'decor', mount: 'rug', size: [6, 4], slot: 'metal' },

  { id: 'sign', name: 'Logo ou letreiro', cat: 'parede', mount: 'wall', size: [2, 1], hang: 1.9, slot: 'accent' },
];

export const CATALOG: Record<string, CatalogDef> = Object.fromEntries(list.map((d) => [d.id, d]));
/** O letreiro tem aba própria, então não aparece na lista de móveis. */
export const SHOP = list.filter((d) => d.id !== 'sign');
