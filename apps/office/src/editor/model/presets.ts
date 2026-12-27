// Estilos prontos e plantas iniciais.
import { CATALOG } from './catalog.ts';
import { entriesOf, WalkMap } from './crew.ts';
import { applyStyle, canHang, captureStyle, NAME_MAX, shellCorners, signTint, uid, type FloorItem, type FloorPaint, type OfficeScene, type OfficeStyle, type Room, type Rot, type Wall, type WallItem, type WallKind, type WallPaint } from './scene.ts';

const wp = (finish: WallPaint['finish'], color: string, color2: string, led?: string): WallPaint => (led ? { finish, color, color2, led } : { finish, color, color2 });
const fp = (finish: FloorPaint['finish'], color: string, color2: string): FloorPaint => ({ finish, color, color2 });

export const STYLES: OfficeStyle[] = [
  {
    id: 'loft', name: 'Loft industrial', time: 'day', backdrop: '#c9b8a3',
    palette: { wood: '#a87445', fabric: '#a9612f', metal: '#2f2f33', accent: '#e39a2d' },
    walls: { n: wp('tijolo', '#a9563c', '#d3bfa6'), e: wp('concreto', '#b9b4aa', '#8f8a80'), s: wp('concreto', '#b9b4aa', '#8f8a80'), w: wp('concreto', '#b9b4aa', '#8f8a80'), inner: wp('concreto', '#c6c1b7', '#8f8a80') },
    floor: fp('madeira', '#8f6040', '#6d452c'),
    areas: { soft: fp('carpete', '#3a3836', '#a9612f'), hard: fp('xadrez', '#e9e1d2', '#a9612f') }, sign: '#ffe2ad',
  },
  {
    id: 'cyber', name: 'Cyberpunk', time: 'night', backdrop: '#0d0f1c',
    palette: { wood: '#343a52', fabric: '#54408f', metal: '#1c1f2c', accent: '#19d3f2' },
    walls: { n: wp('ripado', '#2b3150', '#171b2e', '#ff3db4'), e: wp('lisa', '#2b3150', '#171b2e', '#19d3f2'), s: wp('lisa', '#2b3150', '#171b2e', '#19d3f2'), w: wp('concreto', '#343b5c', '#1f2438', '#19d3f2'), inner: wp('lisa', '#363d61', '#1f2438', '#ff3db4') },
    floor: fp('neon', '#1b2036', '#2f6bff'),
    areas: { soft: fp('carpete', '#231a40', '#7a35b0'), hard: fp('neon', '#1c1630', '#ff3db4') }, sign: '#19e0ff',
  },
  {
    id: 'mini', name: 'Minimalista', time: 'day', backdrop: '#dcdcd4',
    palette: { wood: '#d9b98a', fabric: '#9aa7a4', metal: '#eeeeea', accent: '#3f7466' },
    walls: { n: wp('ripado', '#dcc19a', '#b8986c'), e: wp('lisa', '#f1eee6', '#dcd7cb'), s: wp('lisa', '#f1eee6', '#dcd7cb'), w: wp('lisa', '#f1eee6', '#dcd7cb'), inner: wp('lisa', '#f1eee6', '#dcd7cb') },
    floor: fp('madeira', '#d8bd95', '#bfa178'),
    areas: { soft: fp('carpete', '#b9c2bd', '#96a59e'), hard: fp('porcelanato', '#eceae3', '#d3d0c6') },
  },
  {
    id: 'casa', name: 'Home office', time: 'dusk', backdrop: '#e0b48e',
    palette: { wood: '#b27a48', fabric: '#cf7f5c', metal: '#5d534a', accent: '#e6b040' },
    walls: { n: wp('faixa', '#efe3cd', '#8ea584'), e: wp('faixa', '#efe3cd', '#8ea584'), s: wp('lisa', '#efe3cd', '#8ea584'), w: wp('lisa', '#8ea584', '#efe3cd'), inner: wp('lisa', '#efe3cd', '#8ea584') },
    floor: fp('madeira', '#b98558', '#956540'),
    areas: { soft: fp('carpete', '#8c9c85', '#6d7f69'), hard: fp('xadrez', '#f1e6d2', '#c9765a') },
  },
  {
    id: 'tropical', name: 'Tropical', time: 'day', backdrop: '#a9d8cf',
    palette: { wood: '#c48a50', fabric: '#f0b134', metal: '#f4efe2', accent: '#ef5f55' },
    walls: { n: wp('lisa', '#158474', '#0f6a5d'), e: wp('azulejo', '#f2f4ef', '#3277b8'), s: wp('lisa', '#f6ecd6', '#e5d6b6'), w: wp('faixa', '#f6ecd6', '#f0b134'), inner: wp('lisa', '#f6ecd6', '#e5d6b6') },
    floor: fp('xadrez', '#f1e8d6', '#d98062'),
    areas: { soft: fp('carpete', '#2b8a7b', '#1d6d61'), hard: fp('porcelanato', '#f3efe4', '#d9cfb8') }, sign: '#ffd45c',
  },
  {
    id: 'arcade', name: 'Fliperama 90', time: 'night', backdrop: '#1d1130',
    palette: { wood: '#e08a3c', fabric: '#e2466c', metal: '#38264f', accent: '#ffd23f' },
    walls: { n: wp('listras', '#6a349c', '#532681', '#ffd23f'), e: wp('listras', '#6a349c', '#532681'), s: wp('lisa', '#6a349c', '#532681'), w: wp('lisa', '#23787f', '#195b61', '#ff5f8f'), inner: wp('lisa', '#23787f', '#195b61') },
    floor: fp('carpete', '#3f2a63', '#5a3f86'),
    areas: { soft: fp('carpete', '#1f5f66', '#e2466c'), hard: fp('xadrez', '#ffd9a0', '#5b2d8a') },
  },
];

export const styleById = (id: string): OfficeStyle => STYLES.find((s) => s.id === id) ?? STYLES[0];

type I = [catalogId: string, x: number, z: number, rot?: Rot, variant?: string];
type W = [catalogId: string, wallId: string, at: number, y: number, variant?: string, side?: 1 | -1];
type D = [ax: number, az: number, bx: number, bz: number, kind: WallKind, id: string];

function make(name: string, w: number, d: number, style: OfficeStyle, items: I[], wall: W[], inner: D[] = [], patches: [number, number, number, number, FloorPaint][] = [], sign = '', rooms: Room[] = [], where: [wallId: string, at: number] = ['n', w / 4]): OfficeScene {
  const corners = shellCorners(w, d);
  const shell: Wall[] = (['n', 'e', 's', 'w'] as const).map((id) => ({ id, ...corners[id], kind: 'solid', paint: style.walls[id], shell: true }));
  const wallItems: WallItem[] = wall.map(([catalogId, wallId, at, y, variant, side]) => ({ id: uid('p'), catalogId, wallId, side: side ?? 1, at, y, ...(variant ? { variant } : {}) }));
  if (sign) wallItems.push({ id: uid('p'), catalogId: 'sign', wallId: where[0], side: 1, at: where[1], y: 2.05, sign: { finish: 'neon', width: 3, text: sign, font: 'forte', tint: signTint(style) } });
  const base: OfficeScene = {
    schemaVersion: 1, id: uid('escritorio'), name, size: { w, d }, wallHeight: 3, time: style.time, style,
    walls: [...shell, ...inner.map(([ax, az, bx, bz, kind, id]): Wall => ({ id, a: [ax, az], b: [bx, bz], kind, paint: style.walls.inner }))],
    floor: style.floor,
    patches: patches.map(([x, z, pw, pd, floor]) => ({ id: uid('f'), x, z, w: pw, d: pd, floor })),
    items: items.map(([catalogId, x, z, rot, variant]): FloorItem => ({ id: uid('m'), catalogId, x, z, rot: rot ?? 0, ...(variant ? { variant } : {}) })),
    wallItems, assets: {}, ...(rooms.length ? { rooms } : {}),
  };
  return applyStyle(base, style);
}

export interface Starter { id: string; name: string; hint: string; build(style: OfficeStyle): OfficeScene }

export const STARTERS: Starter[] = [
  { id: 'vazio', name: 'Vazio', hint: '8 × 7 m', build: (s) => make('Meu escritório', 16, 14, s, [], [['door_standard', 'w', 1.5, 1.1]]) },
  {
    id: 'home', name: 'Home office', hint: '6 × 5 m',
    build: (s) => make('Home office', 12, 10, s, [
      ['rug_rect', 3, 4], ['desk_standard', 4, 0], ['chair_ergonomic', 5, 2, 2], ['plant_small', 4, 0], ['bookshelf', 9, 0], ['plant_tall', 0, 0],
      ['armchair', 0, 5, 1], ['floor_lamp', 0, 4], ['coffee_table', 3, 5, 1],
    ], [['window_large', 'n', 3, 1.65], ['poster', 'w', 2, 1.75, 'mountains'], ['door_standard', 'e', 4, 1.1], ['wall_shelf', 'e', 1.6, 1.8]]),
  },
  {
    id: 'studio', name: 'Estúdio', hint: '10 × 8 m',
    build: (s) => make('Estúdio', 20, 16, s, [
      ['desk_standard', 1, 1], ['chair_ergonomic', 2, 3, 2], ['desk_standard', 6, 1, 0, 'single'], ['chair_ergonomic', 7, 3, 2], ['desk_standard', 11, 1, 0, 'note'], ['chair_ergonomic', 12, 3, 2],
      ['plant_palm', 18, 0], ['bookshelf', 15, 0], ['desk_lamp', 11, 1],
      ['rug_rect', 1, 9], ['sofa_3', 1, 13, 2], ['coffee_table', 2, 10], ['armchair', 5, 10, 3], ['floor_lamp', 0, 12],
      ['meeting_table_6', 12, 9], ['chair_meeting', 12, 7], ['chair_meeting', 15, 7], ['chair_meeting', 12, 12, 2], ['chair_meeting', 15, 12, 2],
      ['kitchen_counter', 9, 14, 2], ['coffee_machine', 10, 14, 2], ['mini_fridge', 13, 14, 2], ['plant_tall', 18, 14],
    ], [['window_large', 'w', 5.4, 1.65], ['window_large', 'w', 2.6, 1.65], ['whiteboard_wall', 'e', 4.5, 1.6], ['door_standard', 'e', 6.7, 1.1], ['window_large', 'n', 8.2, 1.75]], [], [], 'MEU TIME'),
  },
  {
    id: 'andar', name: 'Salão aberto', hint: '14 × 11 m',
    build: (s) => make('Escritório AIOffice', 28, 22, s, [
      // trabalho
      ['desk_standard', 1, 1], ['chair_ergonomic', 2, 3, 2], ['desk_standard', 6, 1, 0, 'single'], ['chair_ergonomic', 7, 3, 2], ['desk_standard', 11, 1], ['chair_ergonomic', 12, 3, 2],
      ['desk_standard', 1, 7, 0, 'note'], ['chair_ergonomic', 2, 9, 2], ['desk_standard', 6, 7], ['chair_gamer', 7, 9, 2], ['desk_standard', 11, 7, 0, 'single'], ['chair_ergonomic', 12, 9, 2],
      ['plant_small', 1, 1], ['mug', 9, 2], ['books', 11, 1], ['desk_lamp', 1, 7], ['plant_small', 9, 7], ['drawer_pedestal', 5, 1], ['drawer_pedestal', 10, 7],
      // sala de reunião
      ['meeting_table_6', 22, 0, 1], ['chair_meeting', 20, 0, 1], ['chair_meeting', 20, 3, 1], ['chair_meeting', 25, 3, 3], ['plant_tall', 26, 0],
      // lounge
      ['rug_logo', 1, 14], ['sofa_3', 1, 19, 2], ['coffee_table', 3, 16], ['armchair', 6, 15, 3], ['beanbag', 0, 15, 1], ['floor_lamp', 7, 19], ['arcade_cabinet', 0, 12, 1], ['plant_palm', 8, 20],
      // copa
      ['kitchen_sink', 24, 20, 2], ['kitchen_counter', 20, 20, 2], ['coffee_machine', 21, 20, 2], ['plant_small', 23, 20], ['mini_fridge', 18, 20, 2], ['vending_machine', 26, 17, 3],
      ['cafe_table', 20, 14], ['stool', 19, 14, 1], ['stool', 22, 14, 3], ['cafe_table', 23, 16], ['stool', 22, 16, 1], ['stool', 25, 16, 3],
      ['server_rack', 16, 0], ['bookshelf', 13, 20, 2], ['water_cooler', 17, 21, 2],
    ], [
      ['window_wide', 'w', 2.6, 1.5], ['window_wide', 'w', 8.4, 1.5], ['quota_wall', 'n', 4, 2.05], ['tv_dashboard', 'n', 11, 1.7, 'chart'], ['window_large', 'e', 2, 1.65], ['whiteboard_wall', 'm1', 2, 1.6, undefined, 1],
      ['door_standard', 'e', 6.4, 1.1], ['poster', 'e', 9.6, 1.75, 'rio'], ['wall_clock', 'e', 7.6, 2.1],
    ], [[18, 0, 18, 8, 'solid', 'm1'], [18, 8, 24, 8, 'glass', 'm2']],
      [[18, 12, 10, 10, { finish: 'xadrez', color: '#ece9e1', color2: s.palette.fabric }], [18, 0, 10, 8, { finish: 'carpete', color: s.palette.metal, color2: s.palette.fabric }]], 'AIOFFICE'),
  },
  {
    id: 'salas', name: 'Andar completo', hint: '20 × 15 m, 7 salas',
    build: (s) => make('Escritório AIOffice', 40, 30, s, [
      // projeto A
      ['desk_standard', 1, 0], ['chair_ergonomic', 2, 2, 2], ['desk_standard', 5, 0, 0, 'single'], ['chair_ergonomic', 6, 2, 2], ['desk_standard', 9, 0], ['chair_ergonomic', 10, 2, 2],
      ['desk_standard', 1, 6, 0, 'note'], ['chair_ergonomic', 2, 8, 2], ['desk_standard', 5, 6], ['chair_ergonomic', 6, 8, 2], ['plant_small', 1, 0], ['mug', 8, 1], ['books', 9, 0], ['desk_lamp', 1, 6],
      // projeto B
      ['desk_standard', 15, 0, 0, 'single'], ['chair_gamer', 16, 2, 2], ['desk_standard', 19, 0], ['chair_gamer', 20, 2, 2], ['desk_standard', 23, 0, 0, 'note'], ['chair_gamer', 24, 2, 2],
      ['desk_standard', 15, 6], ['chair_gamer', 16, 8, 2], ['desk_standard', 19, 6, 0, 'single'], ['chair_gamer', 20, 8, 2], ['server_rack', 26, 6, 3], ['plant_small', 22, 0], ['desk_lamp', 15, 6],
      // reunião
      ['rug_rect', 31, 3], ['meeting_table_6', 31, 4], ['chair_meeting', 31, 2], ['chair_meeting', 35, 2], ['chair_meeting', 31, 7, 2], ['chair_meeting', 35, 7, 2], ['plant_tall', 38, 0],
      // corredor
      ['plant_tall', 38, 14], ['water_cooler', 28, 12],
      // recepção
      ['rug_logo', 3, 21, 1], ['reception_desk', 10, 20, 3], ['chair_ergonomic', 12, 22, 3], ['waiting_bench', 4, 29, 2], ['waiting_bench', 9, 29, 2], ['plant_palm', 14, 28], ['plant_tall', 14, 16], ['plant_small', 10, 20],
      // copa
      ['kitchen_sink', 16, 18, 1], ['kitchen_counter', 16, 22, 1], ['coffee_machine', 16, 23, 1], ['mini_fridge', 16, 26, 1], ['vending_machine', 16, 28, 1],
      ['cafe_table', 22, 20], ['stool', 21, 20, 1], ['stool', 24, 20, 3], ['cafe_table', 23, 25], ['stool', 22, 25, 1], ['stool', 25, 25, 3], ['plant_palm', 26, 28],
      // lounge
      ['rug_round', 32, 20], ['sofa_3', 31, 18], ['coffee_table', 32, 22], ['beanbag', 37, 21, 3], ['floor_lamp', 30, 18], ['arcade_cabinet', 38, 24, 3], ['pingpong_table', 30, 26], ['plant_palm', 38, 28],
    ], [
      ['window_wide', 'n', 3.2, 1.5], ['window_large', 'n', 12.8, 1.65], ['tv_dashboard', 'n', 17, 1.7, 'chart'], ['window_wide', 'w', 12, 1.5], ['wall_clock', 'w', 8, 2.1],
      ['elevator_door', 'w', 5, 1.2], ['door_double_glass', 'w', 2, 1.1], ['window_wide', 'e', 3, 1.5], ['window_wide', 'e', 11.5, 1.5],
      ['door_standard', 'd1', 5.5, 1.1], ['door_standard', 'd2', 5.5, 1.1], ['door_standard', 'd3', 4, 1.1], ['door_double_glass', 'd4', 4, 1.1], ['arch_opening', 'd5', 3, 1.15], ['arch_opening', 'd6', 3, 1.15], ['arch_opening', 'd7', 3, 1.15],
      ['quota_wall', 'd10', 3, 2.05, undefined, -1], ['room_nameplate', 'd1', 4.3, 1.75], ['room_nameplate', 'd2', 4.3, 1.75], ['room_nameplate', 'd3', 2.8, 1.75], ['whiteboard_wall', 'd8', 3, 1.6, undefined, -1], ['poster', 'd9', 4.5, 1.7, 'rio', 1], ['tv_dashboard', 'd7', 5, 1.65, 'chart', -1],
    ], [
      [0, 12, 14, 12, 'glass', 'd1'], [14, 12, 28, 12, 'glass', 'd2'], [28, 12, 40, 12, 'glass', 'd3'], [0, 16, 16, 16, 'glass', 'd4'], [16, 16, 28, 16, 'solid', 'd5'], [28, 16, 40, 16, 'solid', 'd6'],
      [28, 16, 28, 30, 'solid', 'd7'], [28, 0, 28, 12, 'solid', 'd8'], [16, 16, 16, 30, 'solid', 'd9'], [14, 0, 14, 12, 'solid', 'd10'],
    ],
      [[16, 16, 12, 14, { finish: 'xadrez', color: '#ece9e1', color2: s.palette.fabric }], [28, 16, 12, 14, { finish: 'carpete', color: s.palette.metal, color2: s.palette.fabric }], [28, 0, 12, 12, { finish: 'carpete', color: s.palette.metal, color2: s.palette.fabric }]],
      'AIOFFICE', [
        { id: 'projeto-a', name: 'Projeto A', role: 'project', x: 0, z: 0, w: 14, d: 12 },
        { id: 'projeto-b', name: 'Projeto B', role: 'project', x: 14, z: 0, w: 14, d: 12 },
        { id: 'reuniao', name: 'Reunião', role: 'meeting', x: 28, z: 0, w: 12, d: 12 },
        { id: 'corredor', name: 'Corredor', role: 'corridor', x: 0, z: 12, w: 40, d: 4 },
        { id: 'recepcao', name: 'Recepção', role: 'reception', x: 0, z: 16, w: 16, d: 14 },
        { id: 'copa', name: 'Copa', role: 'cafe', x: 16, z: 16, w: 12, d: 14 },
        { id: 'lounge', name: 'Lounge', role: 'lounge', x: 28, z: 16, w: 12, d: 14 },
      ]),
  },
  {
    id: 'terreo', name: 'Térreo com recepção', hint: '18 × 13 m, 4 salas',
    build: (s) => make('Térreo', 36, 26, s, [
      // recepção
      ['rug_logo', 2, 14], ['lobby_turnstile', 1, 19], ['lobby_turnstile', 5, 19], ['reception_desk', 10, 18, 3], ['chair_ergonomic', 12, 20, 3], ['plant_small', 10, 18],
      ['waiting_bench', 3, 25, 2], ['waiting_bench', 8, 25, 2], ['plant_palm', 18, 24], ['plant_tall', 18, 12],
      // copa
      ['kitchen_sink', 1, 0], ['kitchen_counter', 5, 0], ['coffee_machine', 6, 0], ['mini_fridge', 9, 0], ['vending_machine', 11, 0], ['water_cooler', 13, 0],
      ['cafe_table', 2, 7], ['stool', 1, 7, 1], ['stool', 4, 7, 3], ['cafe_table', 14, 6], ['stool', 13, 6, 1], ['stool', 16, 6, 3], ['plant_palm', 18, 0],
      // reunião
      ['rug_rect', 25, 3], ['meeting_table_6', 25, 4], ['chair_meeting', 25, 2], ['chair_meeting', 29, 2], ['chair_meeting', 25, 7, 2], ['chair_meeting', 29, 7, 2], ['chair_meeting', 23, 4, 1], ['chair_meeting', 31, 4, 3], ['plant_tall', 34, 0],
      // lounge
      ['sofa_3', 24, 24, 2], ['coffee_table', 25, 20], ['armchair', 30, 20, 3], ['beanbag', 22, 22, 1], ['floor_lamp', 23, 25], ['arcade_cabinet', 34, 20, 3], ['pingpong_table', 28, 15], ['plant_palm', 34, 24],
    ], [
      ['elevator_door', 'w', 5.2, 1.2], ['door_double_glass', 'w', 1.6, 1.1], ['floor_directory', 'w', 3.45, 1.55], ['window_wide', 'w', 10.4, 1.5],
      ['window_large', 'n', 5, 1.75], ['wall_clock', 'n', 8, 2.1], ['tv_dashboard', 'n', 14, 1.7, 'chart'], ['window_wide', 'e', 3, 1.5], ['window_wide', 'e', 10, 1.5],
      ['arch_opening', 'd1', 5.4, 1.15], ['room_nameplate', 'd1', 3.85, 1.75], ['corridor_sign', 'd1', 7.5, 1.7], ['door_standard', 'd2', 4, 1.1], ['room_nameplate', 'd2', 2.8, 1.75],
      ['arch_opening', 'd3', 3.5, 1.15], ['room_nameplate', 'd3', 5.2, 1.75], ['whiteboard_wall', 'd4', 3, 1.6, undefined, -1],
      ['quota_wall', 'd3', 1.3, 1.8, undefined, -1], ['tv_dashboard', 'd3', 5.6, 1.65, 'chart', -1],
    ], [[0, 12, 20, 12, 'solid', 'd1'], [20, 12, 36, 12, 'glass', 'd2'], [20, 12, 20, 26, 'solid', 'd3'], [20, 0, 20, 12, 'solid', 'd4']],
      [[0, 0, 20, 12, { finish: 'xadrez', color: '#ece9e1', color2: s.palette.fabric }], [20, 0, 16, 12, { finish: 'carpete', color: s.palette.metal, color2: s.palette.fabric }], [20, 12, 16, 14, { finish: 'carpete', color: s.palette.metal, color2: s.palette.fabric }]],
      'AIOFFICE', [
        { id: 'recepcao', name: 'Recepção', role: 'reception', x: 0, z: 12, w: 20, d: 14 },
        { id: 'copa', name: 'Copa', role: 'cafe', x: 0, z: 0, w: 20, d: 12 },
        { id: 'lounge', name: 'Lounge', role: 'lounge', x: 20, z: 12, w: 16, d: 14 },
        { id: 'reuniao', name: 'Reunião', role: 'meeting', x: 20, z: 0, w: 16, d: 12 },
      ], ['d1', 1.75]),
  },
  {
    id: 'projetos', name: 'Andar de projetos', hint: '20 × 14,5 m, 6 salas',
    build: (s) => make('Projetos', 40, 29, s, [
      // projeto A
      ['desk_standard', 1, 0], ['chair_ergonomic', 2, 2, 2], ['desk_standard', 5, 0, 0, 'single'], ['chair_ergonomic', 6, 2, 2], ['desk_standard', 9, 0], ['chair_ergonomic', 10, 2, 2],
      ['desk_standard', 1, 6, 0, 'note'], ['chair_ergonomic', 2, 8, 2], ['desk_standard', 5, 6], ['chair_ergonomic', 6, 8, 2], ['plant_small', 1, 0], ['mug', 8, 1], ['desk_lamp', 1, 6],
      // projeto B
      ['desk_standard', 15, 0, 0, 'single'], ['chair_gamer', 16, 2, 2], ['desk_standard', 19, 0], ['chair_gamer', 20, 2, 2], ['desk_standard', 23, 0, 0, 'note'], ['chair_gamer', 24, 2, 2],
      ['desk_standard', 15, 6], ['chair_gamer', 16, 8, 2], ['desk_standard', 19, 6, 0, 'single'], ['chair_gamer', 20, 8, 2], ['server_rack', 26, 6, 3], ['plant_small', 22, 0],
      // reunião
      ['rug_rect', 32, 3], ['meeting_table_6', 32, 4], ['chair_meeting', 32, 2], ['chair_meeting', 36, 2], ['chair_meeting', 32, 7, 2], ['chair_meeting', 36, 7, 2], ['chair_meeting', 30, 4, 1], ['chair_meeting', 38, 4, 3], ['plant_tall', 38, 0],
      // projeto C
      ['chair_ergonomic', 3, 19], ['desk_standard', 2, 21, 2], ['chair_ergonomic', 9, 19], ['desk_standard', 8, 21, 2, 'single'], ['chair_ergonomic', 15, 19], ['desk_standard', 14, 21, 2],
      ['chair_ergonomic', 3, 25], ['desk_standard', 2, 27, 2, 'note'], ['chair_ergonomic', 9, 25], ['desk_standard', 8, 27, 2], ['bookshelf', 14, 28, 2], ['plant_palm', 18, 27], ['desk_lamp', 2, 22],
      // projeto D
      ['chair_gamer', 23, 19], ['desk_standard', 22, 21, 2, 'single'], ['chair_gamer', 29, 19], ['desk_standard', 28, 21, 2], ['chair_gamer', 35, 19], ['desk_standard', 34, 21, 2, 'note'],
      ['chair_gamer', 23, 25], ['desk_standard', 22, 27, 2], ['chair_gamer', 29, 25], ['desk_standard', 28, 27, 2, 'single'], ['filing_cabinet', 34, 28, 2], ['plant_palm', 38, 27], ['books', 28, 22],
      // corredor
      ['plant_tall', 38, 12],
    ], [
      ['elevator_door', 'w', 7.25, 1.2], ['window_wide', 'w', 3, 1.5], ['window_wide', 'w', 11.4, 1.5], ['window_wide', 'n', 3.2, 1.5], ['window_large', 'n', 12.8, 1.65], ['tv_dashboard', 'n', 17, 1.7, 'chart'],
      ['window_wide', 'e', 3, 1.5], ['window_wide', 'e', 11.4, 1.5],
      ['door_standard', 'd1', 5.5, 1.1], ['door_standard', 'd2', 5.5, 1.1], ['door_standard', 'd3', 4, 1.1], ['door_standard', 'd4', 5, 1.1], ['door_standard', 'd5', 5, 1.1],
      ['room_nameplate', 'd1', 4.3, 1.75], ['room_nameplate', 'd2', 4.3, 1.75], ['room_nameplate', 'd3', 2.8, 1.75], ['room_nameplate', 'd4', 3.8, 1.75, undefined, -1], ['room_nameplate', 'd5', 3.8, 1.75, undefined, -1],
      ['quota_wall', 'd7', 3, 2.05, undefined, -1], ['floor_directory', 'd1', 1.5, 1.55], ['corridor_sign', 'd2', 1.8, 1.7], ['whiteboard_wall', 'd6', 3, 1.6, undefined, -1], ['whiteboard_wall', 'd8', 3.6, 1.6, undefined, 1], ['poster', 'd8', 3.6, 1.7, 'rio', -1],
    ], [
      [0, 12, 14, 12, 'glass', 'd1'], [14, 12, 28, 12, 'glass', 'd2'], [28, 12, 40, 12, 'glass', 'd3'], [0, 17, 20, 17, 'glass', 'd4'], [20, 17, 40, 17, 'glass', 'd5'],
      [28, 0, 28, 12, 'solid', 'd6'], [14, 0, 14, 12, 'solid', 'd7'], [20, 17, 20, 29, 'solid', 'd8'],
    ],
      [[28, 0, 12, 12, { finish: 'carpete', color: s.palette.metal, color2: s.palette.fabric }]],
      '', [
        { id: 'projeto-a', name: 'Projeto A', role: 'project', x: 0, z: 0, w: 14, d: 12 },
        { id: 'projeto-b', name: 'Projeto B', role: 'project', x: 14, z: 0, w: 14, d: 12 },
        { id: 'reuniao', name: 'Reunião', role: 'meeting', x: 28, z: 0, w: 12, d: 12 },
        { id: 'corredor', name: 'Corredor', role: 'corridor', x: 0, z: 12, w: 40, d: 5 },
        { id: 'projeto-c', name: 'Projeto C', role: 'project', x: 0, z: 17, w: 20, d: 12 },
        { id: 'projeto-d', name: 'Projeto D', role: 'project', x: 20, z: 17, w: 20, d: 12 },
      ]),
  },
];

/**
 * Andar novo e vazio do mesmo prédio: tamanho, altura, hora, estilo e marca do andar `from`.
 * O elevador se repete no mesmo lugar; sem elevador, nasce uma porta de entrada.
 */
export function blankFloor(from: OfficeScene, name: string): OfficeScene {
  const lifts = from.wallItems.filter((i) => CATALOG[i.catalogId]?.lift && ['n', 'e', 's', 'w'].includes(i.wallId)).map((i) => ({ ...i, id: uid('p') }));
  const stairs = from.items.filter((i) => CATALOG[i.catalogId]?.lift).map((i) => ({ ...i, id: uid('m') })), ways = lifts.length + stairs.length;
  const base = make('Andar novo', from.size.w, from.size.d, styleOf(from), [], ways ? [] : [['door_standard', 'w', 1.5, 1.1]]);
  return dress({ ...base, wallHeight: from.wallHeight, items: stairs, wallItems: [...base.wallItems, ...lifts] }, from, name);
}
const styleOf = (from: OfficeScene): OfficeStyle => ({ ...captureStyle(from, from.style.name), id: from.style.id });
/** Nome, identificador novo, hora e marca do prédio. */
function dress(doc: OfficeScene, from: OfficeScene, name: string): OfficeScene {
  const mark = from.brandId ? from.assets[from.brandId] : undefined;
  return { ...doc, id: uid('andar'), name: name.trim().slice(0, NAME_MAX) || 'Andar novo', time: from.time, ...(mark ? { brandId: from.brandId, assets: { [from.brandId!]: mark } } : {}) };
}

/** Modelos para um andar novo, na ordem de mostrar. */
export const FLOOR_TEMPLATES = ['vazio', 'terreo', 'projetos', 'salas', 'andar', 'studio', 'home'].map((id) => { const s = STARTERS.find((k) => k.id === id)!; return { id, name: s.name, hint: id === 'vazio' ? 'Do tamanho do andar aberto' : s.hint }; });

/** Andar novo com a planta de um modelo. Sem modelo, ou com um desconhecido: vazio. */
export function floorFrom(from: OfficeScene, name: string, templateId?: string): OfficeScene {
  const starter = templateId && templateId !== 'vazio' ? STARTERS.find((s) => s.id === templateId) : undefined;
  if (!starter) return blankFloor(from, name);
  const doc = starter.build(styleOf(from));
  // O mesmo modelo pode virar vários andares: cada sala precisa de identificador só dela.
  return withLift(dress({ ...doc, ...(doc.rooms ? { rooms: doc.rooms.map((r) => ({ ...r, id: uid('sala') })) } : {}) }, from, name));
}
/** Planta feita para andar único ganha elevador, se houver um canto livre de onde se chega às salas. */
function withLift(doc: OfficeScene): OfficeScene {
  if (doc.wallItems.some((i) => CATALOG[i.catalogId].lift)) return doc;
  const map = new WalkMap(doc), door = entriesOf(doc, map)[0], def = CATALOG.elevator_door;
  for (const wallId of ['w', 'n', 'e', 's']) {
    const length = (wallId === 'n' || wallId === 's' ? doc.size.w : doc.size.d) / 2;
    for (let at = 1; at <= length - 1; at += 0.25) {
      const item: WallItem = { id: uid('p'), catalogId: def.id, wallId, side: 1, at, y: def.hang! };
      if (!canHang(doc, item)) continue;
      const next = { ...doc, wallItems: [...doc.wallItems, item] }, mine = entriesOf(next, map).find((e) => e.id === item.id);
      if (mine && (!door || map.region(mine.cell) === map.region(door.cell))) return next;
    }
  }
  return doc;
}

/** O que a pessoa pode ter mudado num andar: planta, móveis, peças, pinturas e salas. Identificador, nome, hora e marca não contam. */
function layoutOf(d: OfficeScene): string {
  const n = (v: number): number => Math.round(v * 1000) / 1000, flat = (p: { finish: string; color: string; color2: string; led?: string; tile?: string }) => [p.finish, p.color, p.color2, p.led ?? '', p.tile ?? ''];
  return JSON.stringify([d.size.w, d.size.d, n(d.wallHeight), flat(d.floor),
    d.walls.map((w) => [w.id, w.a, w.b, w.kind, !!w.shell, flat(w.paint)]),
    d.patches.map((p) => [p.x, p.z, p.w, p.d, flat(p.floor)]),
    d.items.map((i) => [i.catalogId, i.x, i.z, i.rot, i.variant ?? '', i.color ?? '']),
    d.wallItems.map((i) => [i.catalogId, i.wallId, i.side, n(i.at), n(i.y), i.variant ?? '', i.color ?? '', i.text ?? '', i.rows ?? [], i.sign ? [i.sign.finish, n(i.sign.width), i.sign.tint ?? '', i.sign.assetId ?? '', i.sign.text ?? '', i.sign.font ?? ''] : '']),
    (d.rooms ?? []).map((r) => [r.name, r.role, r.projectId ?? '', !!r.named, r.color ?? '', r.x, r.z, r.w, r.d])]);
}
/** O andar está como saiu de um modelo, sem nenhuma mudança da pessoa. Na dúvida, `false`. */
export function untouched(doc: OfficeScene): boolean {
  const mine = layoutOf(doc);
  return STARTERS.some((s) => { const made = s.build(doc.style); return mine === layoutOf(made) || mine === layoutOf(withLift(made)); });
}
