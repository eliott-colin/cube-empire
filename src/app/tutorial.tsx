import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { TRIBES, UNITS } from '@/game/data';
import { C } from '@/ui/theme';

const STEPS: [string, string][] = [
  ['1. Les étoiles', 'Chaque ville produit des étoiles à chaque tour : niveau de la ville, +1 pour la capitale, plus les ateliers, parcs et marchés. Les étoiles financent tout.'],
  ['2. Les technologies', 'Ouvrez « Technologies » pour débloquer récoltes, bâtiments et unités. L’arbre compte quatre paliers : chaque technologie de départ mène à une technologie de palier 4. Le coût augmente avec le nombre de villes. La Philosophie réduit toutes les recherches de 33 %. La Fortification permet de construire des murailles.'],
  ['3. Exploiter', 'Touchez une case de votre territoire portant une ressource (fruits, animaux, poissons, céréales, minerai) pour la récolter ou y bâtir. Chaque récolte ajoute de la population.'],
  ['4. Faire grandir les villes', 'Quand la population atteint le seuil, la ville monte de niveau et vous choisissez un bonus. Connecter une ville à la capitale par la route ou un port ajoute aussi de la population.'],
  ['5. Les unités', 'Recrutez dans une ville libre (une unité de plus que le niveau de la ville). Une unité peut se déplacer puis attaquer si elle a « Assaut », ou attaquer puis bouger si elle a « Repli ».'],
  ['6. Capturer', 'Entrez dans un village neutre ou une ville ennemie, tenez la position jusqu’au tour suivant, puis touchez « Capturer ».'],
  ['7. Combat', 'Forêts, montagnes et villes augmentent la défense ; les murailles la quadruplent. L’unité attaquée riposte si l’attaquant est à sa portée.'],
  ['8. Victoire', 'Perfection : meilleur score après 30 tours. Domination : éliminer toutes les autres tribus. Gloire (en ligne) : meilleur score au terme du nombre de tours fixé.'],
];

export default function Tutorial() {
  return (
    <ScrollView style={{ backgroundColor: C.bg }} contentContainerStyle={styles.content}>
      {STEPS.map(([t, d]) => (
        <View key={t} style={styles.card}>
          <Text style={styles.h}>{t}</Text>
          <Text style={styles.p}>{d}</Text>
        </View>
      ))}
      <View style={styles.card}>
        <Text style={styles.h}>Unités</Text>
        {Object.values(UNITS).map((u) => (
          <Text key={u.type} style={styles.p}>
            {u.name} — Att {u.attack} / Déf {u.defense} / Mvt {u.move} / PV {u.hp} / Portée {u.range}
            {u.trainable ? ` / ★${u.cost}` : ' / obtenu par croissance'}
          </Text>
        ))}
      </View>
      <View style={styles.card}>
        <Text style={styles.h}>Tribus</Text>
        {Object.values(TRIBES).map((t) => (
          <Text key={t.id} style={styles.p}>
            <Text style={{ color: t.color, fontWeight: '800' }}>■ {t.name}</Text> — {t.description}
          </Text>
        ))}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, gap: 12, maxWidth: 720, width: '100%', alignSelf: 'center' },
  card: { backgroundColor: C.panel, borderRadius: 12, padding: 14, gap: 6 },
  h: { color: C.text, fontSize: 17, fontWeight: '800' },
  p: { color: C.muted, fontSize: 14, lineHeight: 20 },
});
