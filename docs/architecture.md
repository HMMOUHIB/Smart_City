# Architecture

## Vue d'ensemble

```
 Navigateur (React, hébergé sur S3 site statique)
     │  HTTPS + JWT                                    │ PUT photo (URL pré-signée, 5 min)
     ▼                                                 ▼
 API Gateway (REST, 24 routes, CORS, throttling)    S3 bucket photos (privé)
     │                                                 │ ObjectCreated
     ▼                                                 ▼
 Lambda auth · incidents · admin  ──────────────▶  Lambda photoProcessor
     │  (Node.js 22, rôle LabRole)                     │ (type réel, taille)
     ▼                                                 ▼
 DynamoDB  table unique + 4 GSI  ── Streams ──▶  Lambda notifier ──▶ notifications (DynamoDB + CloudWatch Logs)
     ▲
     └── EventBridge rate(1 hour) ──▶ Lambda priorityRefresh

 CloudWatch : logs JSON (rétention 7 j), métriques EMF (namespace SmartCity), 4 alarmes, 1 tableau de bord
```

## Couches

| Couche | Où | Rôle |
|---|---|---|
| Présentation | `frontend/` (React + Vite) → bucket S3 site web | écrans citoyen / opérateur / admin, carte 3D MapLibre |
| API | API Gateway `smartcity-api`, `template.yaml` | points d'entrée REST, CORS, limitation de débit |
| Logique métier | `backend/src/handlers` (entrée Lambda) → `backend/src/services` → `backend/src/domain` (règles pures) | rôles, cycle de vie, priorité, doublons |
| Données | `backend/src/data` → DynamoDB + S3 | modèle à table unique, photos |

Les règles métier (`domain/`) sont des fonctions pures sans AWS : elles sont testées unitairement et réutilisées telles quelles.

## Pourquoi AWS fait partie de la logique (et pas seulement de l'hébergement)

- **Intégrité du cycle de vie** : chaque transition est une écriture conditionnelle DynamoDB (`status = :from`) dans une transaction avec l'événement d'historique. Deux opérateurs qui cliquent en même temps → un seul réussit, l'autre reçoit 409.
- **Unicité des comptes** : transaction DynamoDB (utilisateur + verrou e-mail).
- **Détection de doublons** : l'index GSI4 (géohash) ne lit que les incidents des 9 cellules autour du point.
- **Photos** : le dépôt dans S3 déclenche la validation ; aucun fichier ne passe par la Lambda.
- **Notifications** : produites par DynamoDB Streams, pas par l'API.
- **Priorité qui vieillit** : déclenchée par EventBridge.

Retirer S3, DynamoDB Streams ou EventBridge supprime une fonctionnalité, pas seulement l'hébergement.

## Choix techniques

| Choix | Raison |
|---|---|
| Lambda Node.js 22 | même langage que le frontend ; runtime géré ; le SDK AWS v3 est léger |
| Une Lambda par domaine (auth, incidents, admin) + 3 Lambdas événementielles | démarrages à froid limités, permissions et logs lisibles par domaine |
| JWT maison (HS256, `crypto` de Node) | Cognito peut être restreint dans le Learner Lab ; aucune dépendance externe |
| DynamoDB à la demande | coût proportionnel à l'usage, rien à dimensionner |
| Table unique + GSI | chaque écran = 1 requête `Query`, jamais de `Scan` |
| Photos par URL pré-signée | contourne la limite de 10 Mo d'API Gateway et de 6 Mo de Lambda |
| MapLibre GL + tuiles OpenFreeMap (OpenStreetMap) côté navigateur, sans clé | AWS ne stocke que les coordonnées (exigé §9.2) |

## Vérification Learner Lab (Livrable 2)

| Contrainte | Réponse |
|---|---|
| Pas de création de rôle IAM | chaque fonction déclare `Role: arn:aws:iam::<compte>:role/LabRole` ; la stack ne crée **aucun** `AWS::IAM::Role` (vérifié par un test et par `python simulator/aws_check.py check`) |
| Régions us-east-1 / us-west-2 | `samconfig.toml` fixe **us-east-1** |
| Sessions limitées | 100 % serverless : rien à redémarrer après une session |
| Crédit limité | DynamoDB à la demande, mémoire 256 Mo, logs 7 jours, throttling API 50 req/s, test de charge court |
| E-mail / SMS bloqués | notifications enregistrées dans DynamoDB (affichées dans l'app) et journalisées (`notification.sent`) — consultables avec `aws_check.py notifications` |
| Services de carte / IA | non utilisés : carte côté frontend, doublons par algorithme simple |
| Cognito potentiellement indisponible | authentification applicative (scrypt + JWT) |

Le script `python simulator/aws_check.py check` produit le tableau « service / accessible » à coller dans le rapport, avec les captures de la console.

## Coût estimé

`python simulator/aws_check.py cost --requests 100000` (prix publics us-east-1, ordre de grandeur) :

| Poste | 100 000 requêtes / mois |
|---|---|
| API Gateway | ~0,35 $ |
| Lambda (requêtes + calcul) | ~0,10 $ |
| DynamoDB à la demande | ~0,20 $ |
| S3 | ~0,03 $ |
| CloudWatch (logs, ~15 métriques EMF, 4 alarmes) | ~5 $ |
| **Total** | **≈ 6 $ / mois** |

À l'échelle d'un projet étudiant, la partie fixe (métriques, alarmes) domine ; le reste est quasi gratuit. Le crédit du Learner Lab couvre largement le semestre.

## Limites connues

- Deux signalements identiques envoyés exactement en même temps peuvent créer deux incidents : l'opérateur les fusionne (les doublons sont proposés).
- Le cache des catégories (60 s par conteneur Lambda) : une modification de poids peut mettre une minute à s'appliquer partout.
- Le tableau de bord lit tous les incidents par statut : adapté à quelques milliers d'incidents ; au-delà, maintenir des compteurs via DynamoDB Streams.
- Le site S3 est servi en HTTP (pas de CloudFront dans le Learner Lab) ; l'API, elle, est en HTTPS.
