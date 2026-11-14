# API REST — Smart City Incident & Resource Management

Base URL : `https://<api-id>.execute-api.us-east-1.amazonaws.com/dev` (sortie `ApiUrl` de la stack) — en local `http://localhost:3000`.

- Format : JSON (`Content-Type: application/json`), dates ISO 8601 UTC.
- Authentification : `Authorization: Bearer <token>` (JWT HS256 reçu à la connexion, valable 8 h). Seules les routes marquées **public** s'en passent.
- Les rôles sont vérifiés **dans la Lambda** (jamais seulement dans l'interface).

## Erreurs

Toutes les erreurs ont la même forme :

```json
{ "error": { "code": "INVALID_TRANSITION", "message": "Cannot go from PENDING to CLOSED: the next step is REVIEWED",
             "details": { "from": "PENDING", "to": "CLOSED", "expected": "REVIEWED" }, "requestId": "4b1c…" } }
```

| HTTP | `code` | Quand |
|---|---|---|
| 400 | `VALIDATION_ERROR` | champ manquant ou invalide — `details.field` nomme le champ |
| 401 | `UNAUTHORIZED` | jeton absent, invalide ou expiré ; mauvais mot de passe |
| 403 | `FORBIDDEN` | rôle insuffisant ou ressource d'un autre utilisateur |
| 404 | `NOT_FOUND`, `ROUTE_NOT_FOUND` | ressource ou route inexistante |
| 409 | `CONFLICT` | e-mail déjà utilisé, modification concurrente (écriture conditionnelle DynamoDB refusée) |
| 422 | `INVALID_TRANSITION`, `NOT_A_DUPLICATE`, `USE_ASSIGN`, `NOT_MERGEABLE`, … | requête valide mais règle métier violée |
| 502 / 503 | `DEPENDENCY_ERROR`, `BUSY` | service AWS indisponible ou limité |
| 500 | `INTERNAL_ERROR` | erreur inattendue (journalisée avec le `requestId`) |

## Authentification et compte

| Méthode | Route | Accès | Description |
|---|---|---|---|
| POST | `/auth/register` | public | `{ name, email, password (≥ 8), phone? }` → `201 { token, user }`. Crée toujours un **CITOYEN**. |
| POST | `/auth/login` | public | `{ email, password }` → `{ token, user }`. Compte désactivé → 403. |
| GET | `/me` | connecté | `{ user }` |
| GET | `/me/notifications` | connecté | `{ items: [{ id, incidentId, kind, message, createdAt }] }` — 50 dernières, plus récentes d'abord |

## Signalements (citoyen)

| Méthode | Route | Accès | Description |
|---|---|---|---|
| POST | `/uploads` | CITOYEN (`REPORT`), OPÉRATEUR/ADMIN (`EVIDENCE`) | `{ purpose: "REPORT"\|"EVIDENCE", contentType: "image/jpeg"\|"image/png"\|"image/webp", incidentId? }` → `201 { key, uploadUrl, method: "PUT", headers, expiresIn: 300, maxBytes }`. Le navigateur envoie ensuite le fichier **directement à S3** avec `PUT uploadUrl`. |
| POST | `/reports/preview` | CITOYEN | Simulation de la détection de doublons, **rien n'est écrit**. `{ categoryCode, lat, lng, description? }` → `{ matches: [{ incidentId, decision: "AUTO"\|"SUGGEST", score, distanceM, parts, categoryLabel, description, status, reportCount, priorityLevel, lat, lng }] }` (3 max). |
| POST | `/reports` | CITOYEN | `{ categoryCode, severity: "LOW"\|"MEDIUM"\|"HIGH", description (10–600), lat, lng, address?, photoKey?, choice?: "join"\|"new", joinIncidentId? }` → `201`. Voir ci-dessous. |
| GET | `/reports/mine` | CITOYEN | `{ items: [ report + photoUrl (vignette pré-signée ou null) + incident: { id, status, priorityLevel, priorityScore, reportCount, categoryLabel, updatedAt } ] }` |

Réponse de `POST /reports` :

```json
{ "outcome": "LINKED",                       // ou "CREATED"
  "report":  { "id": "RPT-…", "incidentId": "INC-…", "linkedBy": "AUTO" },   // AUTO | CITIZEN | NEW
  "incident": { "id": "INC-…", "status": "PENDING", "reportCount": 14, "priorityScore": 84, "priorityLevel": "HIGH", … },
  "similarity": { "score": 0.83, "distanceM": 28, "parts": { "distance": 0.9, "category": 1, "time": 1, "text": 0.2 } },
  "suggestions": [ { "incidentId": "INC-…", "score": 0.55, "distanceM": 140 } ] }   // si CREATED
```

- sans `choice` : un doublon fort (score ≥ 0,70, même catégorie, < 300 m) est **rattaché automatiquement** ;
- `choice: "join"` + `joinIncidentId` : le citoyen rejoint un incident proposé par `/reports/preview` (422 `NOT_A_DUPLICATE` s'il n'est plus une correspondance ouverte et proche) ;
- `choice: "new"` : un nouvel incident est créé ; les correspondances restent visibles par l'opérateur (`possibleDuplicates`) qui peut fusionner.

## Incidents (opérateur / admin)

| Méthode | Route | Accès | Description |
|---|---|---|---|
| GET | `/incidents?status=&mine=true` | OPÉRATEUR, ADMIN | `{ items, count }` triés par score de priorité. Opérateur : incidents assignables (PENDING, REVIEWED) + ceux qui lui sont assignés. |
| GET | `/incidents/{id}` | citoyen ayant signalé, opérateur concerné, admin | `{ incident, reports, events, comments, photos, evidence, duplicateCandidates, allowedNext }`. Les signalements des autres citoyens sont anonymisés. URL des photos : lien S3 pré-signé 15 min. |
| POST | `/incidents/{id}/transitions` | OPÉRATEUR, ADMIN | `{ to, note? }` — une seule étape en avant. `note` obligatoire pour `RESOLVED`. `ASSIGNED` passe par `/assign`. |
| POST | `/incidents/{id}/assign` | OPÉRATEUR, ADMIN | `{ operatorId }` — REVIEWED → ASSIGNED, ou réassignation en ASSIGNED / IN_PROGRESS. |
| POST | `/incidents/{id}/comments` | OPÉRATEUR, ADMIN | `{ text }` → `201 { comment }` (visible par les citoyens) |
| POST | `/incidents/{id}/merge` | OPÉRATEUR, ADMIN | `{ intoId }` — l'incident (PENDING/REVIEWED) est fusionné dans `intoId` : ses signalements y sont déplacés, il passe à `MERGED`. |

Cycle de vie : `PENDING → REVIEWED → ASSIGNED → IN_PROGRESS → RESOLVED → CLOSED`. Qui peut agir :

| Étape | Qui |
|---|---|
| → REVIEWED, → ASSIGNED | tout opérateur ou admin |
| → IN_PROGRESS, → RESOLVED, → CLOSED | l'opérateur assigné ou un admin |

## Administration

| Méthode | Route | Accès | Description |
|---|---|---|---|
| GET | `/categories` | connecté | `{ items: [{ code, label, weight, active }] }` (inactives visibles par l'admin seulement) |
| POST | `/admin/categories` | ADMIN | `{ code (A-Z0-9_), label, weight (0–1) }` → 201 ; 409 si le code existe |
| PUT | `/admin/categories/{code}` | ADMIN | `{ label?, weight?, active? }` |
| GET | `/admin/users?role=` | ADMIN | `{ items }` (jamais de hash de mot de passe) |
| POST | `/admin/operators` | ADMIN | `{ name, email, password, phone?, zone? }` → 201 |
| PATCH | `/admin/users/{id}` | ADMIN | `{ active }` — un admin ne peut pas se désactiver (422) |
| GET | `/operators` | OPÉRATEUR, ADMIN | opérateurs actifs `{ items: [{ id, name, zone }] }` |
| GET | `/admin/stats?from=YYYY-MM-DD&to=YYYY-MM-DD` | ADMIN | `{ total, open, resolved, reports, avgResolutionHours, byStatus, byCategory, byZone, byPriority, perDay, topOpen, range }` |
| GET | `/stats/public` | public | `{ total, open, resolved, reports, avgResolutionHours, zones, hotspots }` (page d'accueil, cache 60 s). `hotspots` : jusqu'à 80 incidents ouverts `{ lat, lng, categoryCode, priorityLevel }`, position arrondie à ~100 m, sans description ni auteur |
| GET | `/zones` | public | zones du Grand Tunis `{ items: [{ name, lat, lng }] }` |

## Flux événementiels (sans appel d'API)

| Événement | Fonction | Effet |
|---|---|---|
| Fichier déposé dans le bucket photos (S3 `ObjectCreated`) | `PhotoProcessorFunction` | vérifie le vrai type (octets magiques) et la taille ≤ 5 Mo ; fichier invalide supprimé, photo `REJECTED` |
| Modification d'un incident (DynamoDB Streams) | `NotifierFunction` | notifie chaque citoyen ayant signalé l'incident (stockée + journalisée dans CloudWatch) |
| Toutes les heures (EventBridge) | `PriorityRefreshFunction` | recalcule la priorité des incidents ouverts (l'ancienneté augmente) |
