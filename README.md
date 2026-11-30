# Swordy

Action-RPG multijoueur jouable dans le navigateur : rendu 3D isométrique « diorama
miniature » (Three.js), monde découpé en salles interconnectées à la manière de Dofus,
et combat **en temps réel** synchronisé entre joueurs via WebSocket.

![La Cour du Sanctuaire](docs/preview.png)

![Combat dans la Galerie des Arches](docs/gallery.png)

## Démarrer

```bash
npm install
```

```bash
npm start
```

Puis ouvrez http://localhost:3000 — ouvrez-le dans deux onglets pour tester le multijoueur.

## Commandes

| Touche | Action |
| --- | --- |
| `Z` `Q` `S` `D` / `W` `A` `S` `D` / flèches | se déplacer |
| `Clic gauche` | se déplacer jusqu'à la case (pathfinding A*) |
| `1` `2` `3` | compétences de l'arme équipée (visée au curseur) |
| `Clic droit` | attaque rapide |
| `Tab` / `X` | changer d'arme |

Survoler une icône de sort affiche son indicateur de portée au sol.

## Tests

```bash
npm test
```

`tests/smoke.mjs` lance son propre serveur et pilote deux clients WebSocket : protocole,
passages entre salles, visibilité mutuelle, dégâts, cooldowns, XP, butin, verrou de
niveau et contrôles anti-triche (18 vérifications).

## Contenu actuel

**Biome « Sanctuaire » — 4 salles reliées par leurs bordures**

```
[0,0] Cour du Sanctuaire  ──E──  [1,0] Galerie des Arches
   │S                                 │S
[0,1] Jardin Suspendu     ──E──  [1,1] Autel Oublié
```

`[0,0]` est une zone sûre (point de réapparition). La difficulté des monstres augmente
avec la distance au spawn (`roomTier`).

**Monstres** — Laineux (mêlée, fonceur) et Piaf Vif (distance, garde ses distances).
Ils errent, prennent l'aggro, télégraphient leurs coups, se désengagent (leash) et
réapparaissent après un délai.

**Armes** — Épée et Arc au départ, Bâton runique en butin. Trois compétences chacune :

| Arme | 1 | 2 | 3 |
| --- | --- | --- | --- |
| Épée | Taillade (cône) | Tourbillon (AoE) | Charge (dash perforant) |
| Arc | Tir rapide (projectile) | Pluie de flèches (zone différée) | Volée (3 projectiles) |
| Bâton | Éclat runique | Nova (AoE) | Clignement (téléportation) |

**Progression** — XP, niveaux (PV + puissance), pièces, butin d'armes. La progression
est conservée par pseudo dans `data/players.json`.

## Architecture

```
shared/          code partagé serveur ⇄ navigateur (modules ES)
  world.js       grille des salles, tuiles, collisions, passages
  rules.js       armes, compétences, monstres, courbe d'XP
server/
  index.js       HTTP statique + WebSocket
  game.js        simulation autoritative (monstres, projectiles, dégâts, butin)
  store.js       persistance JSON
public/js/
  engine/        clay.js (géométries/matériaux argile) · scene.js (caméra iso, lumières)
  world/         roomBuilder.js (construction du diorama depuis les tuiles)
  entities/      character.js · monster.js · weapons3d.js
  game/          net.js · input.js · hud.js · effects.js · pathfind.js · nameplate.js
  main.js        boucle de jeu, prédiction locale, interpolation
```

### Modèle réseau

Le serveur fait autorité sur les monstres, les projectiles, les dégâts, le butin et la
progression ; il diffuse un instantané par salle à 20 Hz, uniquement aux joueurs qui s'y
trouvent. Le client prédit son propre déplacement (envoyé à 15 Hz, borné côté serveur
par un contrôle de vitesse) et lisse les autres entités par interpolation exponentielle.
Les compétences sont jouées immédiatement en local puis résolues par le serveur, qui
renvoie les effets et les dégâts à toute la salle.

### Direction artistique

Caméra orthographique fixe à 45° (inclinaison isométrique 35,26°), fond uni `#eef2f9`,
plateau flottant posé sur un socle à gradins avec ombre de contact. Tous les volumes sont
des `RoundedBoxGeometry` biseautés en `MeshStandardMaterial` mat (`roughness` 0.85),
ombres douces `PCFSoftShadowMap`, lumière clé chaude + lanternes `PointLight` orange
`#ffaa00`. Les bordures côté caméra sont abaissées en parapets pour garder le plateau
lisible.

### Ajouter une salle

Ajoutez une entrée dans `ROOMS` (`shared/world.js`) : 13 lignes de 17 caractères, des
`gates` réciproques avec la salle voisine, des `props` et des `spawns`. Rien d'autre à
toucher — le serveur et le constructeur de diorama lisent les mêmes données.
