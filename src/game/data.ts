import type {
  BuildKind,
  LevelReward,
  Resource,
  TechId,
  Terrain,
  TribeId,
  UnitType,
} from './types';

// ---------------------------------------------------------------------------
// Tribus : même arbre technologique, technologie de départ et biais de terrain
// différents. Les valeurs sont un premier jet à équilibrer en playtest.
// ---------------------------------------------------------------------------
export interface TribeDef {
  id: TribeId;
  name: string;
  color: string;
  startTech: TechId;
  description: string;
  special?: boolean;
  /** Pondération des terrains autour de la capitale. */
  terrainBias: Partial<Record<Terrain, number>>;
  resourceBias: Partial<Record<Resource, number>>;
  cityNames: string[];
}

export const TRIBES: Record<TribeId, TribeDef> = {
  montagnards: {
    id: 'montagnards',
    name: 'Montagnards',
    color: '#d64541',
    startTech: 'climbing',
    description: 'Escalade dès le départ. Bonus de défense renforcé en montagne.',
    terrainBias: { mountain: 2 },
    resourceBias: { metal: 1.5 },
    cityNames: ['Rochecrête', 'Pic-Rouge', 'Hautbourg', 'Granitia', 'Faîte', 'Corniche'],
  },
  sylvains: {
    id: 'sylvains',
    name: 'Sylvains',
    color: '#8b5a2b',
    startTech: 'archery',
    description: 'Tir à l’arc dès le départ. Excellents pour le contrôle à distance.',
    terrainBias: { forest: 2 },
    resourceBias: { animal: 1.5 },
    cityNames: ['Boisclair', 'Chênaie', 'Feuillage', 'Sylve', 'Mousseval', 'Ramure'],
  },
  nomades: {
    id: 'nomades',
    name: 'Nomades',
    color: '#e6b422',
    startTech: 'riding',
    description: 'Équitation dès le départ. Très mobiles, expansion rapide.',
    terrainBias: { field: 1.6, forest: 0.5 },
    resourceBias: { fruit: 1.3 },
    cityNames: ['Dunesable', 'Oasis', 'Mirage', 'Sirocco', 'Erg', 'Caravane'],
  },
  insulaires: {
    id: 'insulaires',
    name: 'Insulaires',
    color: '#2e9e5b',
    startTech: 'fishing',
    description: 'Pêche dès le départ. Dominants sur les cartes aquatiques.',
    terrainBias: { water: 1.8 },
    resourceBias: { fish: 1.6 },
    cityNames: ['Récif', 'Lagune', 'Atoll', 'Embrun', 'Corail', 'Marée'],
  },
  batisseurs: {
    id: 'batisseurs',
    name: 'Bâtisseurs',
    color: '#2f6fd6',
    startTech: 'organization',
    description: 'Organisation dès le départ. Croissance économique soutenue.',
    terrainBias: { field: 1.3 },
    resourceBias: { crop: 1.5, fruit: 1.3 },
    cityNames: ['Fondation', 'Pilier', 'Arche', 'Bastide', 'Mortier', 'Voûte'],
  },
  chasseurs: {
    id: 'chasseurs',
    name: 'Chasseurs',
    color: '#8e44ad',
    startTech: 'hunting',
    description: 'Chasse dès le départ. Croissance rapide grâce au gibier.',
    terrainBias: { forest: 1.5 },
    resourceBias: { animal: 2 },
    cityNames: ['Traque', 'Piste', 'Affût', 'Meute', 'Tanière', 'Sentier'],
  },
  givrins: {
    id: 'givrins',
    name: 'Givrins',
    color: '#5bc0de',
    startTech: 'fishing',
    special: true,
    description: 'Tribu spéciale : ses unités gèlent l’eau et y créent des chemins de glace.',
    terrainBias: { water: 1.4 },
    resourceBias: { fish: 1.2 },
    cityNames: ['Givre', 'Banquise', 'Frimas', 'Névé', 'Glacis', 'Aurore'],
  },
};

export const REGULAR_TRIBES: TribeId[] = [
  'montagnards',
  'sylvains',
  'nomades',
  'insulaires',
  'batisseurs',
  'chasseurs',
];

// ---------------------------------------------------------------------------
// Arbre technologique (4 paliers). Chaque technologie de départ mène à une
// technologie de palier 4, pour que toutes les tribus aient la même profondeur.
// ---------------------------------------------------------------------------
export interface TechDef {
  id: TechId;
  name: string;
  tier: 1 | 2 | 3 | 4;
  requires?: TechId;
  unlocks: string;
}

/** Coût de construction des murailles (technologie Fortification). */
export const FORTIFY_COST = 6;

export const TECHS: Record<TechId, TechDef> = {
  climbing: { id: 'climbing', name: 'Escalade', tier: 1, unlocks: 'Déplacement en montagne' },
  fishing: { id: 'fishing', name: 'Pêche', tier: 1, unlocks: 'Pêcher les poissons' },
  hunting: { id: 'hunting', name: 'Chasse', tier: 1, unlocks: 'Chasser les animaux' },
  organization: { id: 'organization', name: 'Organisation', tier: 1, unlocks: 'Cueillir les fruits' },
  riding: { id: 'riding', name: 'Équitation', tier: 1, unlocks: 'Cavalier' },
  archery: { id: 'archery', name: 'Tir à l’arc', tier: 1, unlocks: 'Archer, défense en forêt' },
  mining: { id: 'mining', name: 'Exploitation minière', tier: 2, requires: 'climbing', unlocks: 'Mine' },
  spirituality: { id: 'spirituality', name: 'Spiritualité', tier: 2, requires: 'climbing', unlocks: 'Temple' },
  navigation: { id: 'navigation', name: 'Navigation', tier: 2, requires: 'fishing', unlocks: 'Port, déplacement sur l’eau' },
  forestry: { id: 'forestry', name: 'Exploitation forestière', tier: 2, requires: 'hunting', unlocks: 'Scierie' },
  farming: { id: 'farming', name: 'Agriculture', tier: 2, requires: 'organization', unlocks: 'Ferme' },
  strategy: { id: 'strategy', name: 'Stratégie', tier: 2, requires: 'organization', unlocks: 'Défenseur' },
  roads: { id: 'roads', name: 'Routes', tier: 2, requires: 'riding', unlocks: 'Routes, connexions entre villes' },
  smithery: { id: 'smithery', name: 'Forge', tier: 3, requires: 'mining', unlocks: 'Épéiste' },
  philosophy: { id: 'philosophy', name: 'Philosophie', tier: 3, requires: 'spirituality', unlocks: 'Alphabétisation (-33 % sur la recherche)' },
  mathematics: { id: 'mathematics', name: 'Mathématiques', tier: 3, requires: 'forestry', unlocks: 'Catapulte' },
  trade: { id: 'trade', name: 'Commerce', tier: 3, requires: 'roads', unlocks: 'Marché' },
  diplomacy: { id: 'diplomacy', name: 'Diplomatie', tier: 3, requires: 'strategy', unlocks: 'Capucin (espion)' },
  fortification: { id: 'fortification', name: 'Fortification', tier: 2, requires: 'archery', unlocks: `Murailles constructibles dans une ville (★${FORTIFY_COST})` },
  longbow: { id: 'longbow', name: 'Arc long', tier: 3, requires: 'fortification', unlocks: 'Archers : +1 attaque, +1 défense' },
  warships: { id: 'warships', name: 'Marine de guerre', tier: 3, requires: 'navigation', unlocks: 'Bateaux : attaque 3, défense 2, mouvement 3' },
  monarchy: { id: 'monarchy', name: 'Monarchie', tier: 4, requires: 'philosophy', unlocks: '+1 étoile par ville et par tour' },
  admiralty: { id: 'admiralty', name: 'Amirauté', tier: 4, requires: 'warships', unlocks: 'Ports : +1 étoile par tour. Bateaux : portée 3' },
  engineering: { id: 'engineering', name: 'Ingénierie', tier: 4, requires: 'mathematics', unlocks: 'Catapultes : +1 mouvement, Assaut' },
  tactics: { id: 'tactics', name: 'Tactique', tier: 4, requires: 'diplomacy', unlocks: 'Unités : +1 défense sur votre territoire. Défenseurs : +1 défense. Soins +2 PV' },
  chivalry: { id: 'chivalry', name: 'Chevalerie', tier: 4, requires: 'trade', unlocks: 'Cavaliers : +1 attaque, +1 défense' },
  bastion: { id: 'bastion', name: 'Bastion', tier: 4, requires: 'longbow', unlocks: 'Défense en ville x2,5 (x5 avec murailles)' },
};


export const TECH_ORDER: TechId[] = [
  'climbing', 'mining', 'smithery', 'spirituality', 'philosophy', 'monarchy',
  'fishing', 'navigation', 'warships', 'admiralty',
  'hunting', 'forestry', 'mathematics', 'engineering',
  'organization', 'farming', 'strategy', 'diplomacy', 'tactics',
  'riding', 'roads', 'trade', 'chivalry',
  'archery', 'fortification', 'longbow', 'bastion',
];

// ---------------------------------------------------------------------------
// Unités.
// ---------------------------------------------------------------------------
export interface UnitDef {
  type: UnitType;
  name: string;
  glyph: string;
  attack: number;
  defense: number;
  move: number;
  hp: number;
  range: number;
  cost: number;
  tech?: TechId;
  dash: boolean;
  escape: boolean;
  trainable: boolean;
  stealth?: boolean;
}

export const UNITS: Record<UnitType, UnitDef> = {
  warrior: { type: 'warrior', name: 'Guerrier', glyph: 'G', attack: 2, defense: 2, move: 1, hp: 10, range: 1, cost: 2, dash: true, escape: false, trainable: true },
  archer: { type: 'archer', name: 'Archer', glyph: 'A', attack: 2, defense: 1, move: 1, hp: 10, range: 2, cost: 3, tech: 'archery', dash: true, escape: false, trainable: true },
  defender: { type: 'defender', name: 'Défenseur', glyph: 'D', attack: 1, defense: 3, move: 1, hp: 15, range: 1, cost: 3, tech: 'strategy', dash: false, escape: false, trainable: true },
  rider: { type: 'rider', name: 'Cavalier', glyph: 'C', attack: 2, defense: 1, move: 2, hp: 10, range: 1, cost: 3, tech: 'riding', dash: true, escape: true, trainable: true },
  swordsman: { type: 'swordsman', name: 'Épéiste', glyph: 'É', attack: 3, defense: 3, move: 1, hp: 15, range: 1, cost: 5, tech: 'smithery', dash: true, escape: false, trainable: true },
  catapult: { type: 'catapult', name: 'Catapulte', glyph: 'K', attack: 4, defense: 0, move: 1, hp: 10, range: 3, cost: 8, tech: 'mathematics', dash: false, escape: false, trainable: true },
  giant: { type: 'giant', name: 'Géant', glyph: 'Γ', attack: 5, defense: 4, move: 1, hp: 40, range: 1, cost: 20, dash: true, escape: false, trainable: false },
  capucin: { type: 'capucin', name: 'Capucin', glyph: 'S', attack: 0, defense: 1, move: 2, hp: 10, range: 0, cost: 5, tech: 'diplomacy', dash: false, escape: false, trainable: true, stealth: true },
};

/** Statistiques d'une unité embarquée (sur l'eau). */
export const BOAT = { attack: 1, defense: 1, move: 2, range: 2 };

// ---------------------------------------------------------------------------
// Constructions et récoltes.
// ---------------------------------------------------------------------------
export interface BuildDef {
  kind: BuildKind;
  name: string;
  cost: number;
  tech: TechId;
  pop: number;
  terrain: Terrain[];
  resource?: Resource;
  score: number;
}

export const BUILDS: Record<BuildKind, BuildDef> = {
  harvestFruit: { kind: 'harvestFruit', name: 'Cueillette', cost: 2, tech: 'organization', pop: 1, terrain: ['field'], resource: 'fruit', score: 0 },
  hunt: { kind: 'hunt', name: 'Chasse', cost: 2, tech: 'hunting', pop: 1, terrain: ['forest'], resource: 'animal', score: 0 },
  fish: { kind: 'fish', name: 'Pêche', cost: 2, tech: 'fishing', pop: 1, terrain: ['water'], resource: 'fish', score: 0 },
  farm: { kind: 'farm', name: 'Ferme', cost: 5, tech: 'farming', pop: 2, terrain: ['field'], resource: 'crop', score: 10 },
  lumber: { kind: 'lumber', name: 'Scierie', cost: 3, tech: 'forestry', pop: 1, terrain: ['forest'], score: 10 },
  mine: { kind: 'mine', name: 'Mine', cost: 5, tech: 'mining', pop: 2, terrain: ['mountain'], resource: 'metal', score: 10 },
  port: { kind: 'port', name: 'Port', cost: 5, tech: 'navigation', pop: 1, terrain: ['water'], score: 10 },
  temple: { kind: 'temple', name: 'Temple', cost: 10, tech: 'spirituality', pop: 1, terrain: ['field', 'forest'], score: 150 },
  market: { kind: 'market', name: 'Marché', cost: 8, tech: 'trade', pop: 0, terrain: ['field'], score: 40 },
  road: { kind: 'road', name: 'Route', cost: 2, tech: 'roads', pop: 0, terrain: ['field', 'forest'], score: 0 },
};

// ---------------------------------------------------------------------------
// Récompenses de montée de niveau.
// ---------------------------------------------------------------------------
export const REWARD_LABELS: Record<LevelReward, string> = {
  workshop: 'Atelier : +1 étoile par tour',
  explorer: 'Explorateur : révèle les environs',
  walls: 'Murailles : défense x4 dans la ville',
  resources: 'Ressources : +5 étoiles immédiates',
  borders: 'Frontières : rayon d’influence +1',
  population: 'Population : +3 habitants',
  giant: 'Géant : unité de 40 PV',
  park: 'Parc : +1 étoile par tour et +250 points',
};

export function rewardChoices(level: number): [LevelReward, LevelReward] {
  if (level <= 2) return ['workshop', 'explorer'];
  if (level === 3) return ['walls', 'resources'];
  if (level === 4) return ['borders', 'population'];
  return ['giant', 'park'];
}

export const TERRAIN_NAMES: Record<Terrain, string> = {
  field: 'Plaine',
  forest: 'Forêt',
  mountain: 'Montagne',
  water: 'Eau',
  ice: 'Glace',
};

export const RESOURCE_NAMES: Record<Resource, string> = {
  fruit: 'Fruits',
  crop: 'Céréales',
  animal: 'Animaux',
  fish: 'Poissons',
  metal: 'Minerai',
};
