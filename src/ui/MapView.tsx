import { Image } from 'expo-image';
import { memo, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Animated, Platform, ScrollView, View, type HostInstance, type LayoutChangeEvent, type ScrollViewInstance } from 'react-native';
import { GestureDetector, usePinchGesture } from 'react-native-gesture-handler';
import Svg, { G, Line, Polygon, Rect, Text as SvgText } from 'react-native-svg';

import { TRIBES, UNITS } from '@/game/data';
import { cityById, isExplored, visibleTo } from '@/game/engine';
import type { City, GameState, Tile, Unit } from '@/game/types';
import { SPRITE_META, SPRITES } from './sprites.generated';
import { C } from './theme';

interface Props {
  state: GameState;
  viewer: number;
  selected: { x: number; y: number } | null;
  reach: Set<number>;
  attackTiles: Set<number>;
  zoom: number;
  onTap: (x: number, y: number) => void;
  /** Demande de zoom (molette, pavé tactile, pincement à deux doigts) : facteur multiplicatif. */
  onZoom?: (factor: number) => void;
  /** Bornes du zoom, pour limiter l'agrandissement visuel pendant un pincement. */
  minZoom?: number;
  maxZoom?: number;
}

/** Largeur d'une case à l'écran au zoom 1, en points. */
export const BASE_TILE = 100;
/** Opacité du brouillard : la zone explorée doit ressortir. */
const FOG_OPACITY = 0.38;

/** Couche d'un sprite : clé du manifeste et opacité. */
interface Layer {
  key: string;
  opacity?: number;
}

/**
 * Géométrie : une case fait TW x TH pixels à l'écran (losange 2:1). Les sprites Blender font
 * SPRITE_META.width x height pixels pour une case de tileWidth pixels ; le centre de la face
 * supérieure de la case tombe sur le pixel (anchorX, anchorY) de chaque image.
 */
function geometry(size: number, zoom: number) {
  const TW = BASE_TILE * zoom;
  /** Échelle des éléments d'interface (barres de vie, traits), 1 pour une case de 60 points. */
  const z = TW / 60;
  const TH = TW / 2;
  const k = TW / SPRITE_META.tileWidth;
  const sw = SPRITE_META.width * k;
  const sh = SPRITE_META.height * k;
  const ax = SPRITE_META.anchorX * k;
  const ay = SPRITE_META.anchorY * k;
  // Marges pour que les sprites des cases du bord ne soient pas rognés.
  const ox = (size - 1) * (TW / 2) + ax;
  const oy = ay + 4 * z;
  const width = (size - 1) * TW + sw;
  const height = oy + (size - 1) * TH + (sh - ay);
  /** Centre de la face supérieure de la case (x, y). */
  const center = (x: number, y: number) => ({ cx: (x - y) * (TW / 2) + ox, cy: (x + y) * (TH / 2) + oy });
  return { TW, TH, z, sw, sh, ax, ay, ox, oy, width, height, center };
}

export function MapView({ state, viewer, selected, reach, attackTiles, zoom, onTap, onZoom, minZoom = 0.5, maxZoom = 2 }: Props) {
  const size = state.size;
  const g = geometry(size, zoom);
  const { TW, TH, z, sw, sh, ax, ay, width, height, center } = g;
  // Étiquettes de ville : grossissent moins vite que la carte pour ne pas masquer les cases voisines.
  const lz = 0.6 + 0.4 * z;

  const hRef = useRef<ScrollViewInstance>(null);
  const vRef = useRef<ScrollViewInstance>(null);
  const mapRef = useRef<HostInstance>(null);
  const scroll = useRef({ x: 0, y: 0 });
  const viewport = useRef({ w: 0, h: 0 });
  const prevZoom = useRef(zoom);

  const scrollTo = (x: number, y: number) => {
    scroll.current = { x: Math.max(0, x), y: Math.max(0, y) };
    hRef.current?.scrollTo({ x: scroll.current.x, animated: false });
    vRef.current?.scrollTo({ y: scroll.current.y, animated: false });
  };

  // Centrer la vue sur la capitale du joueur à l'ouverture et au changement de joueur,
  // dès que la taille de la zone d'affichage est connue (onLayout peut arriver après le montage).
  const capital = state.cities.find((c) => c.owner === viewer && c.capital) ?? state.cities.find((c) => c.owner === viewer);
  const centeredFor = useRef<number | null>(null);
  const centerOnCapital = () => {
    const { w, h } = viewport.current;
    if (!capital || w === 0 || centeredFor.current === viewer) return;
    centeredFor.current = viewer;
    const { cx, cy } = center(capital.x, capital.y);
    setTimeout(() => scrollTo(cx - w / 2, cy - h / 2), 50);
  };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(centerOnCapital, [viewer]);

  // Pincement : agrandissement visuel immédiat (transformation, sans redessiner les ~300 images),
  // puis zoom réel au relâchement.
  const [anim] = useState(() => {
    const scale = new Animated.Value(1);
    const fx = new Animated.Value(0);
    const fy = new Animated.Value(0);
    return {
      scale,
      fx,
      fy,
      transform: [
        { translateX: fx },
        { translateY: fy },
        { scale },
        { translateX: Animated.multiply(fx, -1) },
        { translateY: Animated.multiply(fy, -1) },
      ],
    };
  });
  const { scale: pinchScale, fx: pinchFx, fy: pinchFy } = anim;
  /** Point de l'écran (relatif à la zone de carte) à garder fixe au prochain changement de zoom. */
  const zoomFocal = useRef<{ x: number; y: number } | null>(null);

  // Au changement de zoom, garder fixe le point visé (centre de l'écran par défaut) :
  // la carte grandit linéairement avec le zoom.
  useLayoutEffect(() => {
    const ratio = zoom / prevZoom.current;
    prevZoom.current = zoom;
    const { w, h } = viewport.current;
    const f = zoomFocal.current ?? { x: w / 2, y: h / 2 };
    zoomFocal.current = null;
    if (ratio !== 1) scrollTo((scroll.current.x + f.x) * ratio - f.x, (scroll.current.y + f.y) * ratio - f.y);
    // Fin d'un pincement : la carte est maintenant redessinée à la bonne taille.
    pinchScale.setValue(1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [zoom]);

  const pinch = useRef({ fx: 0, fy: 0, s: 1, active: false });
  const zoomRef = useRef(zoom);
  useEffect(() => {
    zoomRef.current = zoom;
  }, [zoom]);
  const clampScale = (s: number) => Math.min(maxZoom / zoomRef.current, Math.max(minZoom / zoomRef.current, s));
  const pinchBegin = (fx: number, fy: number) => {
    const { w, h } = viewport.current;
    pinch.current = { fx, fy, s: 1, active: true };
    // La transformation s'applique autour du centre de la vue : exprimer le foyer par rapport à lui.
    pinchFx.setValue(fx - w / 2);
    pinchFy.setValue(fy - h / 2);
  };
  const pinchUpdate = (s: number) => {
    if (!pinch.current.active) return;
    pinch.current.s = clampScale(s);
    pinchScale.setValue(pinch.current.s);
  };
  const pinchEnd = () => {
    if (!pinch.current.active) return;
    pinch.current.active = false;
    const s = pinch.current.s;
    if (!onZoom || Math.abs(s - 1) < 0.02) {
      pinchScale.setValue(1);
      return;
    }
    zoomFocal.current = { x: pinch.current.fx, y: pinch.current.fy };
    onZoom(s);
  };

  // iOS / Android : pincement à deux doigts (react-native-gesture-handler 3, rappels sur le fil JS).
  const pinchGesture = usePinchGesture({
    enabled: Platform.OS !== 'web',
    disableReanimated: true,
    runOnJS: true,
    onActivate: (e) => pinchBegin(e.focalX, e.focalY),
    onUpdate: (e) => pinchUpdate(e.scale),
    onFinalize: () => pinchEnd(),
  });

  // Web : Ctrl + molette / pincement du pavé tactile, et pincement à deux doigts sur écran tactile.
  useEffect(() => {
    if (Platform.OS !== 'web' || !onZoom) return;
    const el = mapRef.current as unknown as HTMLElement | null;
    if (!el?.addEventListener) return;
    const onWheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      const r = el.getBoundingClientRect();
      zoomFocal.current = { x: e.clientX - r.left, y: e.clientY - r.top };
      // Un cran de molette (deltaY ≈ 100) donne environ ±20 % ; le pavé tactile envoie de petits deltas.
      onZoom(Math.exp(-Math.max(-100, Math.min(100, e.deltaY)) * 0.002));
    };
    let d0 = 0;
    const dist = (t: TouchList) => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);
    const onTouchStart = (e: TouchEvent) => {
      if (e.touches.length !== 2) return;
      const r = el.getBoundingClientRect();
      d0 = dist(e.touches) || 1;
      pinchBegin((e.touches[0].clientX + e.touches[1].clientX) / 2 - r.left, (e.touches[0].clientY + e.touches[1].clientY) / 2 - r.top);
    };
    const onTouchMove = (e: TouchEvent) => {
      if (e.touches.length !== 2 || !pinch.current.active) return;
      // Empêcher le zoom de la page entière et le défilement pendant le pincement.
      e.preventDefault();
      pinchUpdate(dist(e.touches) / d0);
    };
    const onTouchEnd = (e: TouchEvent) => {
      if (e.touches.length < 2) pinchEnd();
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    el.addEventListener('touchstart', onTouchStart, { passive: true });
    el.addEventListener('touchmove', onTouchMove, { passive: false });
    el.addEventListener('touchend', onTouchEnd);
    el.addEventListener('touchcancel', onTouchEnd);
    return () => {
      el.removeEventListener('wheel', onWheel);
      el.removeEventListener('touchstart', onTouchStart);
      el.removeEventListener('touchmove', onTouchMove);
      el.removeEventListener('touchend', onTouchEnd);
      el.removeEventListener('touchcancel', onTouchEnd);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [onZoom]);

  const onLayout = (e: LayoutChangeEvent) => {
    viewport.current = { w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height };
    centerOnCapital();
  };

  // Ordre du peintre : des cases du fond vers celles du premier plan.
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

  const explored = (x: number, y: number) => x >= 0 && y >= 0 && x < size && y < size && isExplored(state, viewer, x, y);
  const owner = (x: number, y: number) => (explored(x, y) ? territoryOwner(state, state.tiles[y * size + x]) : -1);

  const diamond = (cx: number, cy: number) =>
    `${cx},${cy - TH / 2} ${cx + TW / 2},${cy} ${cx},${cy + TH / 2} ${cx - TW / 2},${cy}`;

  return (
    <GestureDetector gesture={pinchGesture}>
    <View ref={mapRef} style={{ flex: 1, overflow: 'hidden', backgroundColor: C.fog }} onLayout={onLayout}>
    <Animated.View
      style={{ flex: 1, transform: anim.transform }}
    >
    <ScrollView
      ref={vRef}
      style={{ flex: 1, backgroundColor: C.fog }}
      contentContainerStyle={{ minHeight: '100%', justifyContent: 'center' }}
      scrollEventThrottle={32}
      onScroll={(e) => (scroll.current.y = e.nativeEvent.contentOffset.y)}
    >
      <ScrollView
        ref={hRef}
        horizontal
        contentContainerStyle={{ minWidth: '100%', justifyContent: 'center' }}
        scrollEventThrottle={32}
        onScroll={(e) => (scroll.current.x = e.nativeEvent.contentOffset.x)}
      >
        <View style={{ width, height }}>
          {/* Calque 1 : sprites, dans l'ordre du peintre */}
          {order.map(([x, y]) => {
            const i = y * size + x;
            const { cx, cy } = center(x, y);
            const layers = tileLayers(state, viewer, x, y, unitMap.get(i));
            return (
              <TileSprites
                key={i}
                left={cx - ax}
                top={cy - ay}
                w={sw}
                h={sh}
                sig={layers.map((l) => `${l.key}@${l.opacity ?? 1}`).join('|')}
                layers={layers}
              />
            );
          })}

          {/* Calque 2 : informations de jeu et zones de clic */}
          <Svg width={width} height={height} style={{ position: 'absolute', left: 0, top: 0 }}>
            {order.map(([x, y]) => {
              const i = y * size + x;
              const { cx, cy } = center(x, y);
              const o = owner(x, y);
              const edges: { x1: number; y1: number; x2: number; y2: number }[] = [];
              if (o >= 0) {
                const T = { x: cx, y: cy - TH / 2 };
                const R = { x: cx + TW / 2, y: cy };
                const B = { x: cx, y: cy + TH / 2 };
                const L = { x: cx - TW / 2, y: cy };
                if (owner(x - 1, y) !== o) edges.push({ x1: T.x, y1: T.y, x2: L.x, y2: L.y });
                if (owner(x, y - 1) !== o) edges.push({ x1: T.x, y1: T.y, x2: R.x, y2: R.y });
                if (owner(x + 1, y) !== o) edges.push({ x1: R.x, y1: R.y, x2: B.x, y2: B.y });
                if (owner(x, y + 1) !== o) edges.push({ x1: B.x, y1: B.y, x2: L.x, y2: L.y });
              }
              return (
                <TileOverlay
                  key={i}
                  x={x}
                  y={y}
                  cx={cx}
                  cy={cy}
                  points={diamond(cx, cy)}
                  zoom={z}
                  borderColor={o >= 0 ? TRIBES[state.players[o].tribe].color : ''}
                  edges={edges.map((e) => `${e.x1},${e.y1},${e.x2},${e.y2}`).join(';')}
                  unit={explored(x, y) ? unitMap.get(i) : undefined}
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
                const { cx, cy } = center(c.x, c.y);
                const label = `${c.capital ? '★ ' : ''}${c.name} · ${c.level}`;
                const w = label.length * 6.4 * lz + 10;
                return (
                  <G key={`lbl${c.id}`} pointerEvents="none">
                    <Rect x={cx - w / 2} y={cy + 12 * z} width={w} height={15 * lz} rx={4} fill="#000" opacity={0.55} />
                    <SvgText x={cx} y={cy + 12 * z + 11 * lz} fill={TRIBES[state.players[c.owner].tribe].color === '#e6b422' ? '#ffe08a' : '#ffffff'} fontSize={11 * lz} fontWeight="bold" textAnchor="middle">
                      {label}
                    </SvgText>
                  </G>
                );
              })}
          </Svg>
        </View>
      </ScrollView>
    </ScrollView>
    </Animated.View>
    </View>
    </GestureDetector>
  );
}

/** Joueur propriétaire du territoire de la case, ou -1. */
function territoryOwner(s: GameState, t: Tile): number {
  if (t.terr === undefined) return -1;
  const c = cityById(s, t.terr);
  return c && c.owner >= 0 ? c.owner : -1;
}

/** Variante de terrain stable pour une case (0 à terrainVariants - 1). */
function variant(x: number, y: number): number {
  const h = (x * 73856093) ^ (y * 19349663);
  return Math.abs(h) % SPRITE_META.terrainVariants;
}

function citySprites(s: GameState, city: City): Layer[] {
  if (city.owner < 0) return [{ key: 'city/village' }];
  const tribe = TRIBES[s.players[city.owner].tribe].id;
  const out: Layer[] = [];
  if (city.walls) out.push({ key: 'city/walls_back' });
  out.push({ key: `city/${tribe}_l${Math.max(1, Math.min(4, city.level))}` });
  if (city.capital) out.push({ key: `city/${tribe}_capital` });
  if (city.walls) out.push({ key: 'city/walls_front' });
  return out;
}

/** Sprites superposés d'une case, du sol vers le haut. */
function tileLayers(s: GameState, viewer: number, x: number, y: number, unit: Unit | undefined): Layer[] {
  if (!isExplored(s, viewer, x, y)) return [{ key: 'terrain/fog', opacity: FOG_OPACITY }];
  const tile = s.tiles[y * s.size + x];
  const v = variant(x, y);
  const out: Layer[] = [{ key: `terrain/${tile.t}_${v}` }];
  if (tile.road && tile.city === undefined) out.push({ key: 'overlay/road' });
  if (tile.t === 'forest' && tile.imp !== 'lumber') out.push({ key: `overlay/trees_${v}` });
  if (tile.r && tile.city === undefined && !tile.imp) out.push({ key: `resource/${tile.r}` });
  if (tile.imp && tile.imp !== 'harvested') out.push({ key: `improvement/${tile.imp}` });
  if (tile.ruin) out.push({ key: 'overlay/ruin' });
  if (tile.city !== undefined) {
    const city = cityById(s, tile.city);
    if (city) out.push(...citySprites(s, city));
  }
  if (unit) {
    const tribe = TRIBES[s.players[unit.owner].tribe].id;
    const opacity = unit.moved && unit.attacked ? 0.7 : 1;
    if (unit.boat) out.push({ key: `unit/${tribe}_boat`, opacity });
    out.push({ key: `unit/${tribe}_${unit.type}`, opacity });
  }
  return out.filter((l) => SPRITES[l.key] !== undefined);
}

const TileSprites = memo(
  function TileSprites({ left, top, w, h, layers }: { left: number; top: number; w: number; h: number; sig: string; layers: Layer[] }) {
    return (
      <View pointerEvents="none" style={{ position: 'absolute', left, top, width: w, height: h }}>
        {layers.map((l, n) => (
          <Image
            key={`${n}:${l.key}`}
            source={SPRITES[l.key]}
            style={{ position: 'absolute', left: 0, top: 0, width: w, height: h, opacity: l.opacity ?? 1 }}
            contentFit="fill"
            transition={0}
            cachePolicy="memory-disk"
          />
        ))}
      </View>
    );
  },
  // Les couches sont recalculées à chaque rendu : comparer leur signature plutôt que la référence.
  (a, b) => a.left === b.left && a.top === b.top && a.w === b.w && a.h === b.h && a.sig === b.sig,
);

interface OverlayProps {
  x: number;
  y: number;
  cx: number;
  cy: number;
  points: string;
  zoom: number;
  borderColor: string;
  /** Segments de frontière « x1,y1,x2,y2 » séparés par « ; ». */
  edges: string;
  unit?: Unit;
  selected: boolean;
  reach: boolean;
  attack: boolean;
  onTap: (x: number, y: number) => void;
}

const TileOverlay = memo(function TileOverlay(p: OverlayProps) {
  const { cx, cy, points, zoom: z, unit } = p;
  const press = () => p.onTap(p.x, p.y);
  // react-native-svg 15.16 (web) recopie toujours onPress dans onClick, y compris quand onPress
  // est absent : un onClick passé seul est écrasé par undefined. onPress fonctionne donc partout.
  const tap = { onPress: press };

  let bar = null;
  if (unit) {
    const def = UNITS[unit.type];
    const by = cy - (unit.type === 'giant' ? 52 : 38) * z;
    bar = (
      <G pointerEvents="none">
        <Rect x={cx - 12 * z} y={by} width={24 * z} height={4 * z} fill="#000" opacity={0.6} />
        <Rect x={cx - 12 * z} y={by} width={(24 * z * unit.hp) / def.hp} height={4 * z} fill={unit.hp / def.hp > 0.5 ? '#52b788' : '#e76f51'} />
      </G>
    );
  }

  return (
    <G>
      {/* Zone de clic invisible (une opacité nulle reste cliquable : le remplissage n'est pas « none ») */}
      <Polygon points={points} fill="#000" fillOpacity={0} {...tap} />
      {p.edges !== '' && (
        <G pointerEvents="none">
          {p.edges.split(';').map((e, n) => {
            const [x1, y1, x2, y2] = e.split(',').map(Number);
            return <Line key={n} x1={x1} y1={y1} x2={x2} y2={y2} stroke={p.borderColor} strokeWidth={1.8 * z} strokeOpacity={0.55} strokeDasharray={`${5 * z} ${4 * z}`} />;
          })}
        </G>
      )}
      {p.reach && <Polygon pointerEvents="none" points={points} fill="#ffffff" fillOpacity={0.18} stroke="#ffffff" strokeOpacity={0.45} strokeWidth={1} strokeDasharray={`${4 * z} ${3 * z}`} />}
      {p.attack && <Polygon pointerEvents="none" points={points} fill={C.danger} fillOpacity={0.25} stroke={C.danger} strokeOpacity={0.6} strokeWidth={1.2} strokeDasharray={`${4 * z} ${3 * z}`} />}
      {p.selected && <Polygon pointerEvents="none" points={points} fill="none" stroke={C.accent} strokeOpacity={0.85} strokeWidth={2} />}
      {bar}
    </G>
  );
});
