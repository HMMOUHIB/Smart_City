# Algorithmes

## 1. Cycle de vie (cahier §7.1) — `backend/src/domain/stateMachine.js`

`PENDING → REVIEWED → ASSIGNED → IN_PROGRESS → RESOLVED → CLOSED`, une étape à la fois, uniquement en avant.

- La fonction `checkTransition(incident, to, acteur)` rejette tout saut (422 `INVALID_TRANSITION` avec l'étape attendue) et tout acteur non autorisé (403).
- La base vérifie aussi : la mise à jour est conditionnelle (`status = ancien statut`), donc un changement concurrent échoue (409) au lieu d'écraser.
- `RESOLVED` exige une note de résolution ; `ASSIGNED` exige un opérateur actif.
- `MERGED` n'est pas une étape : il marque un doublon dont les signalements ont été déplacés.

## 2. Priorité automatique (cahier §7.2) — `backend/src/domain/priority.js`

```
score = 100 × ( 0,35 × catégorie + 0,30 × gravité + 0,20 × signalements + 0,15 × ancienneté )
```

| Facteur | Valeur (0 à 1) | Pourquoi ce poids |
|---|---|---|
| Catégorie | poids réglable par l'admin : fuite d'eau 1,0 · circulation 0,8 · chaussée 0,7 · infrastructure 0,6 · déchets 0,5 · éclairage 0,4 | le risque dépend d'abord de la nature du problème |
| Gravité | faible 0,2 · moyenne 0,55 · élevée 1,0 | appréciation du citoyen, corrigible par l'opérateur |
| Signalements | log(1+n) / log(21), plafonné à 1 → 1 : 0,23 · 5 : 0,59 · 14 : 0,89 | chaque signalement compte mais moins que le précédent (rendement décroissant) |
| Ancienneté | heures / 72, plafonné à 1 | un incident oublié remonte ; recalculé chaque heure (EventBridge) |

Niveaux : **BASSE** < 40 ≤ **MOYENNE** < 70 ≤ **HAUTE**.

Exemples du cahier (vérifiés par `test/domain.test.js`) :

| Cas | Calcul | Score | Niveau |
|---|---|---|---|
| Lampadaire, sévérité faible, 1 signalement, il y a 2 h | 0,35×0,4 + 0,30×0,2 + 0,20×0,23 + 0,15×0,03 | 25 | BASSE |
| Fuite d'eau, sévérité élevée, 14 signalements, il y a 8 h | 0,35×1 + 0,30×1 + 0,20×0,89 + 0,15×0,11 | 84 | HAUTE |

## 3. Détection de doublons (cahier §7.4) — `backend/src/domain/duplicates.js`

Les quatre critères du cahier sont utilisés :

```
similarité = 0,40 × distance + 0,25 × catégorie + 0,15 × temps + 0,20 × texte
```

| Critère | Calcul |
|---|---|
| Distance | 1 − d / 300 m (Haversine), 0 au-delà de 300 m |
| Catégorie | 1 si identique, sinon 0 |
| Temps | 1 − écart en heures / 72 |
| Texte | indice de Jaccard des mots normalisés (minuscules, sans accents, sans mots vides, pluriels simplifiés), meilleur score parmi les 5 dernières descriptions de l'incident |

Décision (seulement si les deux points sont à moins de 300 m) :

| Score | Décision |
|---|---|
| ≥ 0,70 **et** même catégorie | **AUTO** : le signalement est rattaché à l'incident existant (sauf si le citoyen choisit « nouveau ») |
| ≥ 0,50 | **SUGGEST** : nouvel incident, l'opérateur voit le doublon possible et peut fusionner |
| sinon | nouvel incident |

**Le citoyen garde la main** : avant l'envoi, `POST /reports/preview` montre « N personnes ont déjà signalé ce problème » ; il peut rejoindre ce signalement ou en créer un nouveau (qui reste proposé à l'opérateur comme doublon possible).

**Performance** : seuls les incidents ouverts des 9 cellules géohash autour du point, créés dans les 14 derniers jours, sont comparés (index GSI4). Le coût ne dépend pas du nombre total d'incidents.

**Démonstration** (`python simulator/simulate.py scenario`) : 20 signalements de « lampadaire cassé près de l'université », dispersés sur 60 m avec 5 formulations différentes, donnent **un seul incident** à 20 signalements (scores mesurés entre 0,79 et 0,96).

**Pourquoi ces seuils** : une catégorie différente plafonne le score à 0,75, donc deux problèmes de nature différente au même endroit ne sont jamais fusionnés automatiquement ; un même texte à 400 m n'est jamais un doublon (règle de distance). Les seuils pourront être ajustés au Livrable 6 sur des paires étiquetées.
