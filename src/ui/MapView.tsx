import { memo, useEffect, useMemo, useRef } from 'react';
import { Platform, ScrollView, View, type ScrollViewInstance } from 'react-native';
import Svg, { Circle, G, Line, Polygon, Rect, Text as SvgText } from 'react-native-svg';

import { TRIBES, UNITS } from '@/game/data';
import { cityById, isExplored, visibleTo } from '@/game/engine';
import type { City, GameState, Tile, Unit } from '@/game/types';
import { C } from './theme';

interface Props {
  state: GameState;
  viewer: number;
  selected: { x: number; y: number } | null;
  reach: Set<number>;
  attackTiles: Set<number>;
  zoom: number;
  onTap: (x: number, y: number) => void;
}

const TOP: Record<Tile['t'], string> = {
  field: '#9fd26a',
  forest: '#6dbb55',
  mountain: '#b7b2a8',
  water: '#4fa3e0',
  ice: '#e3f4fb',
};

function shade(hex: string, f: number) {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.min(255, Math.max(0, Math.round(((n >> 16) & 255) * f)));
  const g = Math.min(255, Math.max(0, Math.round(((n >> 8) & 255) * f)));
  const b = Math.min(255, Math.max(0, Math.round((n & 255) * f)));
  return `rgb(${r},${g},${b})`;
}

const ELEV: Record<Tile['t'], number> = { field: 3, forest: 4, mountain: 10, water: -3, ice: 1 };

export function MapView({ state, viewer, selected, reach, attackTiles, zoom, onTap }: Props) {
  const TW = 60 * zoom;
  const TH = 30 * zoom;
  const D = 9 * zoom;
  const size = state.size;
  const width = size * TW + TW;
  const height = size * TH + TH * 2 + D * 2;
  const ox = width / 2;
  const oy = TH * 1.5;

  const hRef = useRef<ScrollViewInstance>(null);
  const vRef = useRef<ScrollViewInstance>(null);

  // Centrer la vue sur la capitale du joueur à l'ouverture.
  const capital = state.cities.find((c) => c.owner === viewer && c.capital) ?? state.cities.find((c) => c.owner === viewer);
  useEffect(() => {
    if (!capital) return;
    const sx = (capital.x - capital.y) * (TW / 2) + ox;
    const sy = (capital.x + capital.y) * (TH / 2) + oy;
    const t = setTimeout(() => {
      hRef.current?.scrollTo({ x: Math.max(0, sx - 180), animated: false });
      vRef.current?.scrollTo({ y: Math.max(0, sy - 220), animated: false });
    }, 50);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [viewer, zoom]);

  const order = useMemo(() => {
    const arr: [number, number][] = [];
    for (let s = 0; s < size * 2 - 1; s++)
      for (let x = 0; x < size; x++) {
        const y = s - x;
        if (y >= 0 && y < size) arr.push([x, y]);
      }
    return arr;
  }, [size]);

  const unitMap = new Map<number, Unit>();
  for (const u of state.units) if (visibleTo(state, u, viewer)) unitMap.set(u.y * size + u.x, u);

  return (
    <ScrollView ref={vRef} style={{ flex: 1, backgroundColor: C.fog }} contentContainerStyle={{ minHeight: '100%' }}>
      <ScrollView ref={hRef} horizontal contentContainerStyle={{ minWidth: '100%' }}>
        <View style={{ width, height }}>
          <Svg width={width} height={height}>
            {order.map(([x, y]) => {
              const i = y * size + x;
              return (
                <TileView
                  key={i}
                  x={x}
                  y={y}
                  sx={(x - y) * (TW / 2) + ox}
                  sy={(x + y) * (TH / 2) + oy}
                  TW={TW}
                  TH={TH}
                  D={D}
                  zoom={zoom}
                  tile={state.tiles[i]}
                  explored={isExplored(state, viewer, x, y)}
                  terrColor={terrColor(state, state.tiles[i])}
                  city={state.tiles[i].city !== undefined ? cityById(state, state.tiles[i].city!) : undefined}
                  cityColor={cityColor(state, state.tiles[i])}
                  unit={unitMap.get(i)}
                  unitColor={unitMap.has(i) ? TRIBES[state.players[unitMap.get(i)!.owner].tribe].color : ''}
                  selected={selected?.x === x && selected?.y === y}
                  reach={reach.has(i)}
                  attack={attackTiles.has(i)}
                  onTap={onTap}
                />
              );
            })}
            {/* Étiquettes des villes au premier plan */}
            {state.cities
              .filter((c) => c.owner >= 0 && isExplored(state, viewer, c.x, c.y))
              .map((c) => {
                const lx = (c.x - c.y) * (TW / 2) + ox;
                const ly = (c.x + c.y) * (TH / 2) + oy + TH / 2;
                const label = `${c.capital ? '★ ' : ''}${c.name} · ${c.level}`;
                const w = label.length * 6.4 * zoom + 10;
                return (
                  <G key={`lbl${c.id}`} pointerEvents="none">
                    <Rect x={lx - w / 2} y={ly + 12 * zoom} width={w} height={15 * zoom} rx={4} fill="#000" opacity={0.55} />
                    <SvgText x={lx} y={ly + 23 * zoom} fill={TRIBES[state.players[c.owner].tribe].color === '#e6b422' ? '#ffe08a' : '#ffffff'} fontSize={11 * zoom} fontWeight="bold" textAnchor="middle">
                      {label}
                    </SvgText>
                  </G>
                );
              })}
          </Svg>
        </View>
      </ScrollView>
    </ScrollView>
  );
}

function terrColor(s: GameState, t: Tile): string | undefined {
  if (t.terr === undefined) return undefined;
  const c = cityById(s, t.terr);
  if (!c || c.owner < 0) return undefined;
  return TRIBES[s.players[c.owner].tribe].color;
}
function cityColor(s: GameState, t: Tile): string {
  if (t.city === undefined) return '';
  const c = cityById(s, t.city);
  if (!c || c.owner < 0) return '#d9c8a0';
  return TRIBES[s.players[c.owner].tribe].color;
}

interface TileProps {
  x: number;
  y: number;
  sx: number;
  sy: number;
  TW: number;
  TH: number;
  D: number;
  zoom: number;
  tile: Tile;
  explored: boolean;
  terrColor?: string;
  city?: City;
  cityColor: string;
  unit?: Unit;
  unitColor: string;
  selected: boolean;
  reach: boolean;
  attack: boolean;
  onTap: (x: number, y: number) => void;
}

const TileView = memo(function TileView(p: TileProps) {
  const { sx, sy, TW, TH, D, tile, explored, zoom } = p;
  const e = explored ? ELEV[tile.t] * zoom : 0;
  const top = sy - e;
  const pts = (yy: number) =>
    `${sx},${yy} ${sx + TW / 2},${yy + TH / 2} ${sx},${yy + TH} ${sx - TW / 2},${yy + TH / 2}`;
  const base = explored ? TOP[tile.t] : '#24304a';
  const press = () => p.onTap(p.x, p.y);
  // Sur le web, react-native-svg convertit onPress en gestionnaires « responder » que le DOM
  // ignore (avertissement onResponderTerminate, clic inopérant) : utiliser le clic natif.
  const tap: { onClick?: () => void; onPress?: () => void } =
    Platform.OS === 'web' ? { onClick: press } : { onPress: press };
  const cx = sx;
  const cy = top + TH / 2;

  return (
    <G {...tap}>
      {/* Faces latérales (effet cubique) */}
      <Polygon
        points={`${sx - TW / 2},${top + TH / 2} ${sx},${top + TH} ${sx},${sy + TH + D} ${sx - TW / 2},${sy + TH / 2 + D}`}
        fill={shade(base, 0.78)}
      />
      <Polygon
        points={`${sx + TW / 2},${top + TH / 2} ${sx},${top + TH} ${sx},${sy + TH + D} ${sx + TW / 2},${sy + TH / 2 + D}`}
        fill={shade(base, 0.62)}
      />
      <Polygon points={pts(top)} fill={base} stroke={shade(base, 0.85)} strokeWidth={0.5} />

      {explored && p.terrColor && (
        <Polygon points={pts(top)} fill={p.terrColor} fillOpacity={0.28} stroke={p.terrColor} strokeWidth={1.2 * zoom} strokeOpacity={0.6} />
      )}

      {explored && <TerrainDecor {...p} cx={cx} cy={cy} />}
      {explored && p.city && <CityView city={p.city} color={p.cityColor} cx={cx} cy={cy} zoom={zoom} />}
      {explored && p.unit && <UnitView unit={p.unit} color={p.unitColor} cx={cx} cy={cy} zoom={zoom} />}

      {!explored && (
        <G>
          <Circle cx={cx - 8 * zoom} cy={cy} r={6 * zoom} fill="#3a4766" opacity={0.6} />
          <Circle cx={cx + 6 * zoom} cy={cy - 2 * zoom} r={8 * zoom} fill="#3a4766" opacity={0.6} />
        </G>
      )}

      {p.reach && <Polygon points={pts(top)} fill="#ffffff" fillOpacity={0.3} stroke="#ffffff" strokeWidth={1.5} />}
      {p.attack && <Polygon points={pts(top)} fill={C.danger} fillOpacity={0.35} stroke={C.danger} strokeWidth={2} />}
      {p.selected && <Polygon points={pts(top)} fill="none" stroke={C.accent} strokeWidth={3} />}
    </G>
  );
});

function TerrainDecor({ tile, cx, cy, zoom }: TileProps & { cx: number; cy: number }) {
  const z = zoom;
  const items = [];
  if (tile.t === 'forest' && tile.imp !== 'lumber') {
    for (const [dx, dy] of [[-10, 2], [8, -2], [0, 6]] as const)
      items.push(
        <Polygon
          key={`t${dx}`}
          points={`${cx + dx * z},${cy + (dy - 14) * z} ${cx + (dx + 6) * z},${cy + dy * z} ${cx + (dx - 6) * z},${cy + dy * z}`}
          fill="#2f7d32"
        />,
      );
  }
  if (tile.t === 'mountain') {
    items.push(
      <Polygon key="m" points={`${cx},${cy - 18 * z} ${cx + 14 * z},${cy + 4 * z} ${cx - 14 * z},${cy + 4 * z}`} fill="#8d877c" />,
      <Polygon key="s" points={`${cx},${cy - 18 * z} ${cx + 5 * z},${cy - 10 * z} ${cx - 5 * z},${cy - 10 * z}`} fill="#ffffff" />,
    );
  }
  if (tile.road) items.push(<Line key="r" x1={cx - 14 * z} y1={cy} x2={cx + 14 * z} y2={cy} stroke="#8a6d3b" strokeWidth={3 * z} />);
  if (tile.r && tile.city === undefined) {
    const col = { fruit: '#e63946', crop: '#f4d35e', animal: '#7f5539', fish: '#bde0fe', metal: '#6c757d' }[tile.r];
    if (tile.r === 'crop' || tile.r === 'metal')
      items.push(<Rect key="res" x={cx + 4 * z} y={cy - 2 * z} width={9 * z} height={7 * z} fill={col} stroke="#333" strokeWidth={0.5} />);
    else items.push(<Circle key="res" cx={cx + 8 * z} cy={cy + 2 * z} r={4.5 * z} fill={col} stroke="#333" strokeWidth={0.5} />);
  }
  if (tile.imp && tile.imp !== 'harvested') {
    const col = { farm: '#e9c46a', lumber: '#9c6644', mine: '#495057', port: '#a0522d', temple: '#f8f9fa', market: '#f77f00' }[tile.imp];
    items.push(
      <Rect key="imp" x={cx - 8 * z} y={cy - 12 * z} width={16 * z} height={12 * z} fill={col} stroke="#222" strokeWidth={0.6} />,
      <Polygon key="roof" points={`${cx - 10 * z},${cy - 12 * z} ${cx},${cy - 20 * z} ${cx + 10 * z},${cy - 12 * z}`} fill={shade(col, 0.7)} />,
    );
  }
  if (tile.ruin)
    items.push(
      <Rect key="ru1" x={cx - 9 * z} y={cy - 8 * z} width={6 * z} height={10 * z} fill="#9e9e9e" />,
      <Rect key="ru2" x={cx + 2 * z} y={cy - 5 * z} width={6 * z} height={7 * z} fill="#bdbdbd" />,
    );
  return <G>{items}</G>;
}

function cube(cx: number, by: number, w: number, h: number, color: string, key: string) {
  // Cube isométrique dont la base est centrée en (cx, by).
  const hw = w / 2;
  const q = w / 4;
  return (
    <G key={key}>
      <Polygon points={`${cx - hw},${by - h} ${cx},${by - h + q} ${cx},${by + q} ${cx - hw},${by}`} fill={shade(color, 0.8)} />
      <Polygon points={`${cx + hw},${by - h} ${cx},${by - h + q} ${cx},${by + q} ${cx + hw},${by}`} fill={shade(color, 0.62)} />
      <Polygon points={`${cx},${by - h - q} ${cx + hw},${by - h} ${cx},${by - h + q} ${cx - hw},${by - h}`} fill={shade(color, 1.08)} />
    </G>
  );
}

function CityView({ city, color, cx, cy, zoom }: { city: City; color: string; cx: number; cy: number; zoom: number }) {
  const z = zoom;
  const parts = [];
  if (city.walls)
    parts.push(
      <Polygon
        key="w"
        points={`${cx},${cy - 12 * z} ${cx + 24 * z},${cy} ${cx},${cy + 12 * z} ${cx - 24 * z},${cy}`}
        fill="none"
        stroke="#5c5c5c"
        strokeWidth={3 * z}
      />,
    );
  const n = Math.min(4, city.level);
  const spots = [[-9, 2], [9, 2], [0, -4], [0, 8]];
  for (let k = 0; k < n; k++) {
    const [dx, dy] = spots[k];
    parts.push(cube(cx + dx * z, cy + dy * z, 14 * z, (10 + (k === 2 ? 6 : 0)) * z, color, `c${k}`));
  }
  if (city.owner < 0) parts.push(cube(cx + 9 * z, cy + 2 * z, 12 * z, 7 * z, '#b08968', 'v2'));
  return (
    <G>
      {parts}
    </G>
  );
}

function UnitView({ unit, color, cx, cy, zoom }: { unit: Unit; color: string; cx: number; cy: number; zoom: number }) {
  const z = zoom;
  const def = UNITS[unit.type];
  const big = unit.type === 'giant' ? 1.4 : 1;
  const w = 18 * z * big;
  const h = 16 * z * big;
  const by = cy - 2 * z;
  const exhausted = unit.moved && unit.attacked;
  return (
    <G opacity={exhausted ? 0.75 : 1}>
      {unit.boat && (
        <Polygon points={`${cx - 16 * z},${by - 2 * z} ${cx + 16 * z},${by - 2 * z} ${cx + 10 * z},${by + 6 * z} ${cx - 10 * z},${by + 6 * z}`} fill="#8d5524" />
      )}
      {cube(cx, by, w, h, color, 'u')}
      <SvgText x={cx} y={by - h * 0.35} fill="#ffffff" fontSize={10 * z * big} fontWeight="bold" textAnchor="middle">
        {def.glyph}
      </SvgText>
      <Rect x={cx - 12 * z} y={by - h - 14 * z} width={24 * z} height={4 * z} fill="#000" opacity={0.5} />
      <Rect x={cx - 12 * z} y={by - h - 14 * z} width={(24 * z * unit.hp) / def.hp} height={4 * z} fill={unit.hp / def.hp > 0.5 ? '#52b788' : '#e76f51'} />
    </G>
  );
}
