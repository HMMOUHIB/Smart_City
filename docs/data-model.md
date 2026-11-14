# Modèle de données DynamoDB (table unique)

Une seule table `SmartCity` (à la demande) avec une clé primaire `PK` + `SK` et quatre index globaux. Le préfixe des clés indique le type d'élément.

| Élément | PK | SK | Index |
|---|---|---|---|
| Utilisateur | `USER#<id>` | `PROFILE` | GSI2 : `ROLE#<role>` / `<createdAt>#<id>` |
| Verrou e-mail | `EMAIL#<email>` | `LOCK` | — (garantit un compte par e-mail) |
| Catégorie | `CATEGORY` | `CAT#<code>` | — |
| Incident | `INC#<id>` | `META` | GSI2 : `STATUS#<status>` / `<createdAt>` · GSI3 : `OPERATOR#<id>` / `<createdAt>` · GSI4 : `GEO#<geohash6>` / `<createdAt>` |
| Signalement | `INC#<id>` | `REPORT#<date>#<reportId>` | GSI1 : `CITIZEN#<id>` / `<date>` |
| Événement (historique) | `INC#<id>` | `EVENT#<date>#<n>` | — |
| Commentaire | `INC#<id>` | `COMMENT#<date>#<id>` | — |
| Photo | `PHOTO#<clé S3>` | `META` | — |
| Notification | `USER#<id>` | `NOTIF#<date>#<id>` | — |

## Requêtes et index qui y répondent

| Besoin | Requête |
|---|---|
| Connexion par e-mail | `GetItem EMAIL#<email>` puis `GetItem USER#<id>` |
| Détail complet d'un incident (signalements, historique, commentaires) | **1** `Query PK = INC#<id>` |
| Mes signalements (citoyen) | `Query GSI1 CITIZEN#<id>` (plus récents d'abord) |
| File de l'opérateur par statut | `Query GSI2 STATUS#PENDING` … |
| Incidents assignés à un opérateur | `Query GSI3 OPERATOR#<id>` |
| Doublons possibles autour d'un point | 9 × `Query GSI4 GEO#<cellule> AND GSI4SK >= <date limite>` (cellule + 8 voisines) |
| Utilisateurs par rôle | `Query GSI2 ROLE#OPERATOR` |
| Notifications d'un utilisateur | `Query PK = USER#<id> AND begins_with(SK, NOTIF#)` |
| Tableau de bord | 6 × `Query GSI2 STATUS#<s>` (aucun `Scan`) |

## Écritures transactionnelles

| Action | Transaction |
|---|---|
| Inscription | verrou e-mail (`attribute_not_exists`) + utilisateur |
| Nouveau signalement / nouvel incident | incident + signalement + événement `CREATED` |
| Rattachement d'un doublon | `ADD reportCount 1` (incident encore ouvert) + signalement + événement |
| Changement de statut | mise à jour conditionnelle `status = :from` + événement horodaté |
| Fusion | déplacement des signalements + incident source `MERGED` + compteur cible + 2 événements |

## Géohash

Le géohash découpe la carte en rectangles nommés par une chaîne ; les points proches partagent un préfixe. Avec 6 caractères, une cellule mesure environ 1,2 km × 0,6 km : un rayon de 300 m tient toujours dans la cellule et ses 8 voisines. La recherche de doublons ne lit donc que quelques incidents, quel que soit le nombre total (exigence de performance §5).

## Flux DynamoDB Streams

Le flux est en `NEW_AND_OLD_IMAGES` ; un filtre (`PK` commence par `INC#`) évite de réveiller la Lambda pour les autres éléments. Le notifier compare l'ancien et le nouveau statut pour savoir quoi notifier.
