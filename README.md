# Empire Cubique

Jeu de stratégie 4X au tour par tour sur une planète carrée, en style low-poly isométrique.
Un seul code source Expo (React Native + TypeScript) produit :

- l'application **iOS** et **Android** ;
- la **version web** (export statique) ;
- l'application **Mac** (voir la section dédiée).

## Contenu de la version

| Domaine | Implémenté |
|---|---|
| Solo contre l'IA | Modes Perfection (30 tours) et Domination, 1 à 5 IA, 3 niveaux de difficulté, **jouable hors ligne**, sauvegarde automatique |
| Passe et Joue | 2 à 4 humains sur le même appareil (+ IA optionnelles), écran de transition entre joueurs |
| Multijoueur en ligne | Compte obligatoire (e-mail + mot de passe + pseudo), salons de 2 à 12 joueurs, modes Gloire et Conquête, tours asynchrones, mise à jour en temps réel |
| Économie | Étoiles, revenu par ville (+1 capitale), nourriture/population, montée de niveau avec choix de bonus |
| Technologies | 18 technologies sur 3 paliers, coût indexé sur le nombre de villes, Alphabétisation (-33 %) via Philosophie |
| Unités | Guerrier, Archer, Défenseur, Cavalier, Épéiste, Catapulte, Géant, Capucin (espion), embarcation sur l'eau |
| Combat | Assaut / Repli, riposte, bonus de terrain, murailles x4, soin |
| Carte | Génération procédurale par graine, brouillard de guerre, villages neutres, ruines, ressources biaisées par tribu |
| Tribus | 6 tribus régulières + 1 tribu spéciale (Givrins : gèlent l'eau) |
| Diplomatie | Traités de paix temporaires (6 tours), infiltration par Capucin (vol d'étoiles) |

## Architecture

```
src/
  game/          Moteur pur TypeScript (aucune dépendance React) : règles, IA, génération
    types.ts     Modèle de données (GameState sérialisable en JSON)
    data.ts      Tribus, technologies, unités, constructions (valeurs à équilibrer)
    engine.ts    createGame / applyAction / requêtes pour l'interface
    ai.ts        IA gloutonne
    rng.ts       Aléatoire déterministe (graine stockée dans la partie)
  ui/            Rendu isométrique SVG, écran de jeu, composants
  lib/           Stockage local, client Supabase, authentification, API en ligne
  app/           Écrans (Expo Router)
supabase/migrations/0001_multijoueur.sql   Schéma, RLS et fonctions RPC
tests/simulate.ts                         Parties IA contre IA de bout en bout
```

Le moteur applique chaque action sur une copie de l'état : `applyAction(state, action) → nouvel état`.
Le même moteur sert au solo, au Passe et Joue et au multijoueur.

## Démarrage

Prérequis : Node.js 20 ou plus récent.

```bash
npm install
npm start            # puis touche i (iOS), a (Android) ou w (web)
npm run typecheck
npm run lint
npm test             # 10 parties IA contre IA, vérifie qu'un vainqueur est désigné
```

Le projet utilise `expo-sqlite` (stockage persistant). Expo Go suffit pour le développement
tant que le module est inclus dans Expo Go ; sinon, utiliser un build de développement :
`npx eas-cli@latest build --profile development`.

## Multijoueur : configuration Supabase

1. Créer un projet sur Supabase.
2. Exécuter `supabase/migrations/0001_multijoueur.sql` (éditeur SQL du tableau de bord, ou `supabase db push` avec la CLI).
3. Copier `.env.example` en `.env` et renseigner `EXPO_PUBLIC_SUPABASE_URL` et `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY`.
   **Ne jamais placer la clé `service_role` dans l'application** : tout ce qui commence par `EXPO_PUBLIC_` est embarqué dans le binaire et le site.
4. Authentification > Providers : laisser « Email » activé. Avec la confirmation d'e-mail activée, l'utilisateur doit valider son adresse avant la première connexion.
5. Pour les builds EAS, déclarer les deux variables dans les variables d'environnement EAS (`eas env:create`).

Sans ces variables, l'application fonctionne normalement en solo ; l'écran Multijoueur indique que la configuration est absente.

### Fonctionnement

- Les tables `games` et `game_players` n'acceptent **aucune écriture directe** : tout passe par les RPC `create_game`, `join_game`, `leave_game`, `start_game`, `submit_turn` (SECURITY DEFINER, contrôle de `auth.uid()`).
- `submit_turn` vérifie que l'appelant est le joueur courant et applique un verrou optimiste (`version`).
- Le joueur actif joue localement ; l'état n'est envoyé qu'à la fin du tour. Un brouillon est conservé sur l'appareil en cas de fermeture de l'application.
- Les autres participants reçoivent la mise à jour via Supabase Realtime.

## Visuels (Blender)

Tous les sprites de la carte (terrains, végétation, ressources, aménagements, villes, unités)
sont générés par script, sans retouche manuelle, dans `tools/blender/` :

| Fichier | Rôle |
|---|---|
| `da.py` | Direction artistique : palette, couleurs des tribus, lumière, géométrie de la caméra |
| `kit.py` | Scène, caméra isométrique 2:1, matériaux « peints », primitives low-poly |
| `assets.py` | Modèles (une fonction par sprite) |
| `render_sprites.py` | Rendu, manifeste `src/ui/sprites.generated.ts`, planches de contrôle |

```bash
# Prérequis : Blender 5.x (brew install --cask blender)
blender --background --factory-startup --python tools/blender/render_sprites.py
blender --background --factory-startup --python tools/blender/render_sprites.py -- --only unit/ --samples 16
```

Toutes les images partagent la même caméra et le même cadrage (320 x 480 px, case de 256 px,
centre de la case au pixel 160 x 320) : elles se superposent à la même position dans `MapView`.
Le premier rendu sur GPU Apple compile les noyaux Metal de Cycles (plusieurs minutes, une seule fois).
Contrôle visuel : `tools/blender/out/planche_*.png` et `tools/blender/out/apercu.png`.

## Builds et publication

### iOS et Android

```bash
npx eas-cli@latest login
npx eas-cli@latest build --platform ios --profile production
npx eas-cli@latest build --platform android --profile production
npx eas-cli@latest submit --platform ios
npx eas-cli@latest submit --platform android
```

Remplacer au préalable `ios.bundleIdentifier` et `android.package` dans `app.json`
(valeurs génériques `com.votre-studio.empirecubique` / `com.votrestudio.empirecubique`).

### Mac

Expo ne génère pas d'application macOS native. Deux options, sans code supplémentaire :

1. **Recommandé** : l'application iPad (`supportsTablet: true`) est installable sur les Mac à puce Apple via l'App Store, en laissant la disponibilité Mac activée dans App Store Connect.
2. La version web, installable comme application (PWA) depuis Safari ou Chrome.

Pour un exécutable Mac autonome (y compris Mac Intel), la version web peut être empaquetée avec Tauri ou Electron ; ce n'est pas inclus.

### Web

```bash
npm run build:web     # produit dist/ (site statique, mode « single page »)
```

Déployer `dist/` sur tout hébergeur statique (EAS Hosting, Netlify, Vercel, Cloudflare Pages…) avec redirection de toutes les routes vers `index.html`.

## Limites connues et risques

- **Triche en ligne** : le client fait autorité. Le serveur vérifie l'identité, le tour et la version, mais pas la légalité des actions. Le brouillard de guerre est appliqué à l'affichage seulement : l'état complet transite vers chaque client. Étape suivante recommandée : une Edge Function Supabase qui rejoue les actions avec `src/game/engine.ts` (code pur TypeScript, compatible Deno) et ne renvoie à chaque joueur que sa vue.
- **Pas de minuteur de tour** : un joueur inactif bloque la partie. À ajouter : délai par tour et passage automatique.
- `game_players` est lisible par tout utilisateur connecté (pseudos et tribus des participants).
- Équilibrage non validé : toutes les valeurs de `data.ts` sont un premier jet.
- Non implémenté : ambassades, unités uniques de la tribu spéciale, tribus supplémentaires, matchmaking automatique, matchs miroir explicites, animations de combat.
- Rendu SVG : fluide jusqu'à environ 16x16 cases. Pour les cartes de 12 joueurs (20x20), prévoir `@shopify/react-native-skia`.

## Données personnelles (RGPD)

Le multijoueur traite des données personnelles (adresse e-mail, pseudo, historique de parties).
Avant publication, il convient de définir la base légale (exécution du contrat d'utilisation), la durée de conservation
des comptes et parties inactifs, la procédure de suppression de compte (exigée également par l'App Store et Google Play),
et de choisir une région d'hébergement Supabase dans l'UE. Ces points sont à valider avec le DPO ou le service juridique.

## Dépendances

Versions fixées sur le SDK Expo 58. Avant toute mise à jour ou ajout, vérifier l'existence et l'éditeur des paquets
sur npm (risque de typosquatting et de chaîne d'approvisionnement), puis lancer `npx expo install --check`.
