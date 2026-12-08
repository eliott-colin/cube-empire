import { useCallback, useMemo, useState } from 'react';
import { Modal, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import {
  BUILDS,
  FORTIFY_COST,
  RESOURCE_NAMES,
  REWARD_LABELS,
  TECHS,
  TECH_ORDER,
  TERRAIN_NAMES,
  TRIBES,
  UNITS,
  rewardChoices,
} from '@/game/data';
import {
  atPeace,
  attackTargets,
  buildOptions,
  canAttack,
  canFortify,
  canCapture,
  canMove,
  canResearch,
  cityAt,
  cityIncome,
  hasTech,
  homedUnits,
  income,
  infiltrateTargets,
  isExplored,
  previewCombat,
  ranking,
  reachable,
  score,
  techCost,
  tileAt,
  tileOwner,
  trainableUnits,
  unitAt,
  unitCap,
  visibleTo,
  unitStats,
} from '@/game/engine';
import type { Action, GameState } from '@/game/types';
import { Btn } from './Btn';
import { MapView } from './MapView';
import { C } from './theme';

interface Props {
  state: GameState;
  viewer: number;
  canAct: boolean;
  busy?: string | null;
  /** Applique l'action ; renvoie un message d'erreur ou null. */
  onAction: (a: Action) => string | null;
  onExit: () => void;
  subtitle?: string;
}

// Au-delà de 1,6, les sprites (320 px pour une case de 256 px) seraient agrandis et flous.
const ZOOM_MIN = 0.5;
const ZOOM_MAX = 1.6;
const ZOOM_STEP = 1.25;
const clampZoom = (z: number) => Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, Math.round(z * 100) / 100));

export function GameScreen({ state, viewer, canAct, busy, onAction, onExit, subtitle }: Props) {
  const [sel, setSel] = useState<{ x: number; y: number } | null>(null);
  const [zoom, setZoom] = useState(1);
  const zoomBy = useCallback((f: number) => setZoom((z) => clampZoom(z * f)), []);
  const [modal, setModal] = useState<null | 'tech' | 'diplo' | 'menu' | 'log'>(null);
  const [toast, setToast] = useState<string | null>(null);
  const { width } = useWindowDimensions();
  const wide = width >= 820;

  const me = state.players[viewer];
  const tribe = TRIBES[me.tribe];

  const selUnit = useMemo(() => {
    if (!sel) return undefined;
    const u = unitAt(state, sel.x, sel.y);
    return u && visibleTo(state, u, viewer) ? u : undefined;
  }, [sel, state, viewer]);
  const myUnit = selUnit && selUnit.owner === viewer && canAct ? selUnit : undefined;

  const reach = useMemo(() => {
    if (!myUnit) return new Set<number>();
    return new Set(reachable(state, myUnit).keys());
  }, [myUnit, state]);
  const attackTiles = useMemo(() => {
    if (!myUnit) return new Set<number>();
    return new Set(attackTargets(state, myUnit).map((t) => t.y * state.size + t.x));
  }, [myUnit, state]);

  const run = useCallback(
    (a: Action) => {
      const err = onAction(a);
      if (err) {
        setToast(err);
        setTimeout(() => setToast(null), 2200);
      }
      return !err;
    },
    [onAction],
  );

  const onTap = useCallback(
    (x: number, y: number) => {
      const i = y * state.size + x;
      if (myUnit) {
        const target = unitAt(state, x, y);
        if (target && attackTiles.has(i)) {
          run({ type: 'attack', unitId: myUnit.id, targetId: target.id });
          return;
        }
        if (reach.has(i)) {
          if (run({ type: 'move', unitId: myUnit.id, x, y })) setSel({ x, y });
          return;
        }
      }
      setSel(sel && sel.x === x && sel.y === y ? null : { x, y });
    },
    [state, myUnit, attackTiles, reach, run, sel],
  );

  const pendingCity = state.cities.find((c) => c.owner === viewer && c.pendingRewards.length > 0);
  const offers = state.offers.filter((o) => o.to === viewer);
  const timed = state.settings.mode !== 'domination';

  const panel = (
    <ScrollView style={wide ? styles.sidePanel : styles.bottomPanel} contentContainerStyle={{ padding: 12, gap: 10 }}>
      {sel ? (
        <SelectionPanel state={state} viewer={viewer} canAct={canAct} x={sel.x} y={sel.y} run={run} />
      ) : (
        <Text style={styles.muted}>
          {canAct
            ? 'Touchez une de vos villes pour recruter des unités, ou une unité pour la déplacer.'
            : busy ?? 'En attente des autres joueurs…'}
        </Text>
      )}
    </ScrollView>
  );

  return (
    <SafeAreaView style={styles.root} edges={['top', 'bottom', 'left', 'right']}>
      {/* Barre supérieure */}
      <View style={styles.top}>
        <View style={[styles.dot, { backgroundColor: tribe.color }]} />
        <View style={{ flex: 1 }}>
          <Text style={styles.title} numberOfLines={1}>
            {me.name} · {tribe.name}
          </Text>
          <Text style={styles.muted} numberOfLines={1}>
            {subtitle ? `${subtitle} · ` : ''}Tour {state.turn}
            {timed ? `/${state.settings.maxTurns}` : ''} · Score {score(state, viewer)}
          </Text>
        </View>
        <Text style={styles.stars}>
          ★ {me.stars} <Text style={styles.income}>(+{income(state, viewer)})</Text>
        </Text>
      </View>

      <View style={styles.toolbar}>
        <Btn small label="Technologies" onPress={() => setModal('tech')} />
        <Btn small label={offers.length ? `Diplomatie (${offers.length})` : 'Diplomatie'} onPress={() => setModal('diplo')} />
        <Btn small label="Journal" onPress={() => setModal('log')} />
        <Btn small label="−" onPress={() => zoomBy(1 / ZOOM_STEP)} disabled={zoom <= ZOOM_MIN} />
        <Btn small label="+" onPress={() => zoomBy(ZOOM_STEP)} disabled={zoom >= ZOOM_MAX} />
        <Btn small label="Menu" onPress={() => setModal('menu')} />
      </View>

      <View style={{ flex: 1, flexDirection: wide ? 'row' : 'column' }}>
        <View style={{ flex: 1 }}>
          <MapView
            state={state}
            viewer={viewer}
            selected={sel}
            reach={reach}
            attackTiles={attackTiles}
            zoom={zoom}
            onTap={onTap}
            onZoom={zoomBy}
            minZoom={ZOOM_MIN}
            maxZoom={ZOOM_MAX}
          />
          {busy && (
            <View style={styles.busy}>
              <Text style={styles.busyText}>{busy}</Text>
            </View>
          )}
          {toast && (
            <View style={styles.toast}>
              <Text style={styles.toastText}>{toast}</Text>
            </View>
          )}
        </View>
        {panel}
      </View>

      <View style={styles.bottomBar}>
        <Btn
          tone="primary"
          label={canAct ? 'Fin du tour' : 'Patientez…'}
          disabled={!canAct}
          onPress={() => {
            setSel(null);
            run({ type: 'endTurn' });
          }}
          style={{ flex: 1 }}
        />
      </View>

      {/* Choix de récompense de niveau */}
      <Modal transparent visible={!!pendingCity && canAct} animationType="fade">
        <View style={styles.backdrop}>
          {pendingCity && (
            <View style={styles.card}>
              <Text style={styles.h2}>
                {pendingCity.name} passe au niveau {pendingCity.pendingRewards[0]}
              </Text>
              <Text style={styles.muted}>Choisissez un bonus :</Text>
              {rewardChoices(pendingCity.pendingRewards[0]).map((r) => (
                <Btn key={r} label={REWARD_LABELS[r]} onPress={() => run({ type: 'reward', cityId: pendingCity.id, choice: r })} />
              ))}
            </View>
          )}
        </View>
      </Modal>

      {/* Technologies */}
      <Modal transparent visible={modal === 'tech'} animationType="slide" onRequestClose={() => setModal(null)}>
        <View style={styles.backdrop}>
          <View style={[styles.card, { maxHeight: '85%' }]}>
            <Text style={styles.h2}>Arbre technologique</Text>
            {hasTech(me, 'philosophy') && <Text style={styles.okText}>Alphabétisation : recherche -33 %</Text>}
            <ScrollView contentContainerStyle={{ gap: 6 }}>
              {[1, 2, 3, 4].map((tier) => (
                <View key={tier} style={{ gap: 6 }}>
                  <Text style={styles.h3}>Palier {tier}</Text>
                  {TECH_ORDER.filter((t) => TECHS[t].tier === tier).map((t) => {
                    const def = TECHS[t];
                    const owned = hasTech(me, t);
                    const locked = def.requires && !hasTech(me, def.requires);
                    return (
                      <View key={t} style={styles.techRow}>
                        <View style={{ flex: 1 }}>
                          <Text style={[styles.text, owned && styles.okText]}>
                            {def.name}
                            {locked ? ` (requiert ${TECHS[def.requires!].name})` : ''}
                          </Text>
                          <Text style={styles.small}>{def.unlocks}</Text>
                        </View>
                        {owned ? (
                          <Text style={styles.okText}>Acquise</Text>
                        ) : (
                          <Btn
                            small
                            tone="primary"
                            label={`★ ${techCost(state, viewer, t)}`}
                            disabled={!canAct || !canResearch(state, viewer, t)}
                            onPress={() => run({ type: 'research', tech: t })}
                          />
                        )}
                      </View>
                    );
                  })}
                </View>
              ))}
            </ScrollView>
            <Btn label="Fermer" onPress={() => setModal(null)} />
          </View>
        </View>
      </Modal>

      {/* Diplomatie */}
      <Modal transparent visible={modal === 'diplo'} animationType="slide" onRequestClose={() => setModal(null)}>
        <View style={styles.backdrop}>
          <View style={styles.card}>
            <Text style={styles.h2}>Diplomatie</Text>
            {state.players.map((pl, q) =>
              q === viewer ? null : (
                <View key={q} style={styles.techRow}>
                  <View style={[styles.dot, { backgroundColor: TRIBES[pl.tribe].color }]} />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.text}>
                      {pl.name} · {TRIBES[pl.tribe].name}
                      {!pl.alive ? ' (éliminé)' : ''}
                    </Text>
                    <Text style={styles.small}>
                      {atPeace(state, viewer, q) ? `En paix jusqu’au tour ${me.peace[q]}` : 'En guerre'} · Score {score(state, q)}
                    </Text>
                  </View>
                  {pl.alive && offers.some((o) => o.from === q) ? (
                    <Btn small tone="ok" label="Accepter la paix" disabled={!canAct} onPress={() => run({ type: 'acceptPeace', from: q })} />
                  ) : pl.alive && !atPeace(state, viewer, q) ? (
                    <Btn small label="Proposer la paix" disabled={!canAct} onPress={() => run({ type: 'proposePeace', to: q })} />
                  ) : null}
                </View>
              ),
            )}
            <Btn label="Fermer" onPress={() => setModal(null)} />
          </View>
        </View>
      </Modal>

      {/* Journal */}
      <Modal transparent visible={modal === 'log'} animationType="slide" onRequestClose={() => setModal(null)}>
        <View style={styles.backdrop}>
          <View style={[styles.card, { maxHeight: '80%' }]}>
            <Text style={styles.h2}>Journal</Text>
            <ScrollView>
              {state.log
                .slice()
                .reverse()
                .map((l, i) => (
                  <Text key={i} style={styles.small}>
                    {l}
                  </Text>
                ))}
            </ScrollView>
            <Btn label="Fermer" onPress={() => setModal(null)} />
          </View>
        </View>
      </Modal>

      {/* Menu */}
      <Modal transparent visible={modal === 'menu'} animationType="fade" onRequestClose={() => setModal(null)}>
        <View style={styles.backdrop}>
          <View style={styles.card}>
            <Text style={styles.h2}>Classement</Text>
            <Ranking state={state} />
            <Btn label="Reprendre" tone="primary" onPress={() => setModal(null)} />
            <Btn label="Quitter vers le menu" onPress={onExit} />
          </View>
        </View>
      </Modal>

      {/* Fin de partie */}
      <Modal transparent visible={state.winner !== null} animationType="fade">
        <View style={styles.backdrop}>
          <View style={styles.card}>
            <Text style={styles.h2}>{state.winner === viewer ? 'Victoire !' : 'Partie terminée'}</Text>
            <Text style={styles.text}>
              Vainqueur : {state.winner !== null ? state.players[state.winner].name : ''}
            </Text>
            <Ranking state={state} />
            <Btn label="Retour au menu" tone="primary" onPress={onExit} />
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

function Ranking({ state }: { state: GameState }) {
  return (
    <View style={{ gap: 4 }}>
      {ranking(state).map((r, i) => {
        const pl = state.players[r.player];
        return (
          <View key={r.player} style={styles.techRow}>
            <Text style={styles.text}>{i + 1}.</Text>
            <View style={[styles.dot, { backgroundColor: TRIBES[pl.tribe].color }]} />
            <Text style={[styles.text, { flex: 1 }]}>
              {pl.name}
              {!pl.alive ? ' (éliminé)' : ''}
            </Text>
            <Text style={styles.text}>{r.score}</Text>
          </View>
        );
      })}
    </View>
  );
}

function SelectionPanel({
  state,
  viewer,
  canAct,
  x,
  y,
  run,
}: {
  state: GameState;
  viewer: number;
  canAct: boolean;
  x: number;
  y: number;
  run: (a: Action) => boolean;
}) {
  if (!isExplored(state, viewer, x, y)) return <Text style={styles.muted}>Zone inexplorée.</Text>;
  const t = tileAt(state, x, y);
  const u = unitAt(state, x, y);
  const unit = u && visibleTo(state, u, viewer) ? u : undefined;
  const city = cityAt(state, x, y);
  const me = state.players[viewer];
  const owner = tileOwner(state, x, y);
  const builds = canAct ? buildOptions(state, viewer, x, y) : [];
  const blocks = [];

  if (unit) {
    const def = UNITS[unit.type];
    const st = unitStats(state, unit);
    const mine = unit.owner === viewer;
    const ownerName = state.players[unit.owner].name;
    blocks.push(
      <View key="u" style={styles.block}>
        <Text style={styles.h3}>
          {def.name} {mine ? '' : `· ${ownerName}`}
          {unit.boat ? ' (embarqué)' : ''}
        </Text>
        <Text style={styles.small}>
          PV {unit.hp}/{def.hp} · Att {st.attack} · Déf {st.defense} · Mvt {st.move} · Portée {st.range}
          {st.dash ? ' · Assaut' : ''}
          {st.escape ? ' · Repli' : ''}
        </Text>
        {mine && canAct && (
          <>
            <Text style={styles.small}>
              {canMove(unit) ? 'Peut se déplacer. ' : ''}
              {canAttack(state, unit) ? 'Peut attaquer. ' : ''}
              {!canMove(unit) && !canAttack(state, unit) ? 'A terminé son tour.' : ''}
            </Text>
            {attackTargets(state, unit).map((tg) => {
              const pv = previewCombat(state, unit, tg);
              return (
                <Text key={tg.id} style={styles.small}>
                  Cible {UNITS[tg.type].name} : {pv.damage} dégâts infligés, {pv.retaliation} reçus.
                </Text>
              );
            })}
            <View style={styles.row}>
              {canCapture(state, unit) && (
                <Btn small tone="primary" label={city && city.owner < 0 ? 'Fonder la ville' : 'Capturer'} onPress={() => run({ type: 'capture', unitId: unit.id })} />
              )}
              {!unit.moved && !unit.attacked && unit.hp < def.hp && (
                <Btn small tone="ok" label="Se soigner" onPress={() => run({ type: 'heal', unitId: unit.id })} />
              )}
              {infiltrateTargets(state, unit).map((c) => (
                <Btn key={c.id} small tone="danger" label={`Infiltrer ${c.name}`} onPress={() => run({ type: 'infiltrate', unitId: unit.id, cityId: c.id })} />
              ))}
              <Btn small tone="danger" label="Dissoudre" onPress={() => run({ type: 'disband', unitId: unit.id })} />
            </View>
            {city && city.owner !== viewer && !canCapture(state, unit) && (
              <Text style={styles.small}>Tenez la position jusqu’au prochain tour pour capturer.</Text>
            )}
          </>
        )}
      </View>,
    );
  }

  if (city) {
    const mine = city.owner === viewer;
    blocks.push(
      <View key="c" style={styles.block}>
        <Text style={styles.h3}>
          {city.owner < 0 ? 'Village neutre' : `${city.name}${city.capital ? ' (capitale)' : ''}`}
          {city.owner >= 0 && !mine ? ` · ${state.players[city.owner].name}` : ''}
        </Text>
        {city.owner >= 0 && (
          <Text style={styles.small}>
            Niveau {city.level} · Population {city.pop}/{city.level + 1} · ★ +{cityIncome(state, city)}/tour
            {city.walls ? ' · Murailles' : ''} · Unités {homedUnits(state, city)}/{unitCap(city)}
          </Text>
        )}
        {city.owner < 0 && <Text style={styles.small}>Envoyez une unité et tenez la position un tour pour fonder une ville.</Text>}
        {mine && canAct && canFortify(state, viewer, city) && (
          <View style={styles.row}>
            <Btn
              small
              tone="ok"
              label={`Construire des murailles ★${FORTIFY_COST}`}
              disabled={me.stars < FORTIFY_COST}
              onPress={() => run({ type: 'fortify', cityId: city.id })}
            />
          </View>
        )}
        {mine && canAct && (() => {
          const occupied = !!unitAt(state, city.x, city.y);
          const full = homedUnits(state, city) >= unitCap(city);
          const blocked = occupied
            ? 'Case de la ville occupée : déplacez l’unité pour recruter.'
            : full
              ? `Limite d’unités atteinte (${unitCap(city)}). Faites grandir la ville pour en former d’autres.`
              : null;
          return (
            <View style={styles.recruit}>
              <Text style={styles.recruitTitle}>Recruter une unité</Text>
              <View style={styles.row}>
                {trainableUnits(state, viewer).map((ut) => (
                  <Btn
                    key={ut}
                    small
                    tone="primary"
                    label={`+ ${UNITS[ut].name} ★${UNITS[ut].cost}`}
                    disabled={me.stars < UNITS[ut].cost || !!blocked}
                    onPress={() => run({ type: 'train', cityId: city.id, unit: ut })}
                  />
                ))}
              </View>
              <Text style={styles.small}>
                {blocked ?? 'Touchez une unité pour la former. Elle apparaît sur la case de la ville.'}
              </Text>
            </View>
          );
        })()}
      </View>,
    );
  }

  blocks.push(
    <View key="t" style={styles.block}>
      <Text style={styles.h3}>
        {TERRAIN_NAMES[t.t]}
        {t.r ? ` · ${RESOURCE_NAMES[t.r]}` : ''}
        {t.imp && t.imp !== 'harvested' ? ` · ${BUILDS[t.imp as keyof typeof BUILDS]?.name ?? t.imp}` : ''}
        {t.road ? ' · Route' : ''}
        {t.ruin ? ' · Ruines' : ''}
      </Text>
      <Text style={styles.small}>
        {owner < 0 ? 'Hors territoire' : owner === viewer ? 'Votre territoire' : `Territoire de ${state.players[owner].name}`}
      </Text>
      {builds.length > 0 && (
        <View style={styles.row}>
          {builds.map((b) => (
            <Btn
              key={b}
              small
              tone="ok"
              label={`${BUILDS[b].name} ★${BUILDS[b].cost}${BUILDS[b].pop ? ` (+${BUILDS[b].pop} pop)` : ''}`}
              disabled={me.stars < BUILDS[b].cost}
              onPress={() => run({ type: 'build', x, y, kind: b })}
            />
          ))}
        </View>
      )}
      {canAct && owner === viewer && !city && t.r && builds.length === 0 && (
        <Text style={styles.small}>Recherchez la technologie adaptée pour exploiter cette ressource.</Text>
      )}
    </View>,
  );

  return <View style={{ gap: 8 }}>{blocks}</View>;
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: C.bg },
  top: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 12, paddingVertical: 8 },
  dot: { width: 16, height: 16, borderRadius: 4 },
  title: { color: C.text, fontWeight: '800', fontSize: 16 },
  stars: { color: C.star, fontWeight: '800', fontSize: 18 },
  income: { color: C.muted, fontSize: 13, fontWeight: '600' },
  toolbar: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, paddingHorizontal: 10, paddingBottom: 6 },
  sidePanel: { width: 340, backgroundColor: C.panel, flexGrow: 0 },
  bottomPanel: { maxHeight: 300, backgroundColor: C.panel, flexGrow: 0 },
  bottomBar: { flexDirection: 'row', padding: 10, backgroundColor: C.panel },
  block: { backgroundColor: C.panelLight, borderRadius: 10, padding: 10, gap: 6 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  text: { color: C.text, fontSize: 15 },
  okText: { color: '#80ed99', fontWeight: '700' },
  muted: { color: C.muted, fontSize: 13 },
  small: { color: C.muted, fontSize: 12 },
  h2: { color: C.text, fontSize: 20, fontWeight: '800' },
  h3: { color: C.text, fontSize: 15, fontWeight: '700' },
  recruit: { gap: 6, marginTop: 4, paddingTop: 8, borderTopWidth: 1, borderTopColor: 'rgba(244,241,222,0.15)' },
  recruitTitle: { color: C.accent, fontSize: 13, fontWeight: '800', textTransform: 'uppercase', letterSpacing: 0.5 },
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', alignItems: 'center', justifyContent: 'center', padding: 16 },
  card: { backgroundColor: C.panel, borderRadius: 14, padding: 16, gap: 10, width: '100%', maxWidth: 480 },
  techRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 4 },
  busy: { position: 'absolute', top: 10, alignSelf: 'center', backgroundColor: 'rgba(0,0,0,0.7)', paddingHorizontal: 14, paddingVertical: 8, borderRadius: 20 },
  busyText: { color: C.text, fontWeight: '700' },
  toast: { position: 'absolute', bottom: 12, alignSelf: 'center', backgroundColor: C.danger, paddingHorizontal: 14, paddingVertical: 8, borderRadius: 10 },
  toastText: { color: '#fff', fontWeight: '700' },
});
