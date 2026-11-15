# Smart City — Incident & Resource Management Platform

Citizens report urban problems (broken street light, water leak, damaged road…) with a GPS position and a photo. Municipal operators review, assign, fix and close them. The platform computes a priority score, groups duplicate reports, and gives the administration a dashboard.

Semester project "Architecture Cloud AWS", Projet 4. Fully serverless, built for the **AWS Academy Learner Lab** (LabRole, us-east-1).

<p align="center">
  <img src="docs/maquette/images/01-hero.jpg" alt="Smart City: landing page on desktop and mobile" width="100%">
</p>

<p align="center">
  <a href="docs/maquette/README.md"><b>All mockups</b></a> ·
  <a href="docs/maquette/Smart-City-Mockups.pdf"><b>PDF (8 boards)</b></a> ·
  <a href="#0-see-the-ui-in-2-minutes-no-backend-no-docker"><b>Run the demo</b></a>
</p>

<table>
  <tr>
    <td width="50%"><a href="docs/maquette/images/02-citizen-report.jpg"><img src="docs/maquette/images/02-citizen-report.jpg" alt="Report a problem"></a><br><b>Citizen</b> · report in three steps</td>
    <td width="50%"><a href="docs/maquette/images/03-citizen-tracking.jpg"><img src="docs/maquette/images/03-citizen-tracking.jpg" alt="My incidents"></a><br><b>Citizen</b> · follow every step</td>
  </tr>
  <tr>
    <td><a href="docs/maquette/images/04-operator-board.jpg"><img src="docs/maquette/images/04-operator-board.jpg" alt="Operator Kanban"></a><br><b>Operator</b> · Kanban, no skipped step</td>
    <td><a href="docs/maquette/images/05-3d-city.jpg"><img src="docs/maquette/images/05-3d-city.jpg" alt="3D city"></a><br><b>Live view</b> · interactive 3D city</td>
  </tr>
  <tr>
    <td><a href="docs/maquette/images/06-admin.jpg"><img src="docs/maquette/images/06-admin.jpg" alt="Administration"></a><br><b>Admin</b> · dashboard, categories, users</td>
    <td><a href="docs/maquette/images/07-mobile.jpg"><img src="docs/maquette/images/07-mobile.jpg" alt="Mobile"></a><br><b>Mobile</b> · from 375 px</td>
  </tr>
</table>


| Layer | Technology |
|---|---|
| Frontend | React 19 + Vite, Tailwind CSS v4 tokens, Radix, Uiverse.io elements, TanStack Query & Table, Motion, dnd-kit, MapLibre GL 3D map (OpenFreeMap tiles), deck.gl — hosted as an S3 static website |
| API | Amazon API Gateway (REST), 24 routes |
| Logic | 6 AWS Lambda functions, Node.js 22 (JavaScript) |
| Data | Amazon DynamoDB (single table, 4 GSI, Streams) + Amazon S3 (photos) |
| Events | S3 → photo validation · DynamoDB Streams → notifications · EventBridge hourly → priority refresh |
| Monitoring | CloudWatch JSON logs, EMF metrics, 4 alarms, 1 dashboard |
| Boto3 | `simulator/aws_check.py` (Learner Lab check, stats, logged notifications, cost) and `simulator/simulate.py` (scenario, load test) |

## Project structure

```
smartcity/
├── template.yaml            AWS SAM: every AWS resource (LabRole, no IAM role created)
├── samconfig.toml           stack "smartcity", region us-east-1
├── docker-compose.yml       DynamoDB Local (+ a web UI to browse it)
├── backend/
│   ├── src/handlers/        Lambda entry points (auth, incidents, admin, photoProcessor, notifier, priorityRefresh)
│   ├── src/services/        use cases (reports, incidents, uploads, stats, priority)
│   ├── src/domain/          pure business rules: state machine, priority, duplicates, geo, text
│   ├── src/data/            DynamoDB access (single-table keys, transactions)
│   ├── src/lib/             router + HTTP errors, JWT, validation, logs/metrics, S3 storage
│   ├── local/               local server: plays API Gateway, S3 events, DynamoDB Streams, EventBridge
│   ├── scripts/             create table, seed accounts and demo data
│   └── test/                unit, API and failure tests (node --test)
├── frontend/                React app (see frontend/CHANGELOG.md for the UI design)
├── simulator/               Boto3 / Python scripts
├── scripts/deploy.ps1|.sh   one-command deployment
└── docs/                    architecture, API, data model, algorithms (in French, for the report) + screenshots/
    └── maquette/            English mockups: 8 boards (images/) + Smart-City-Mockups.pdf
```

## 0. See the UI in 2 minutes (no backend, no Docker)

```powershell
cd frontend
npm install
npm run dev:mock        # http://localhost:5173 - demo data in the browser
```

Mock mode runs an in-browser API with the same routes and errors, and the **real** business rules (state machine, priority, duplicates are imported from `backend/src/domain`). Use the demo-account buttons on the login page. Ideal for rehearsing the defence.

## 1. Run everything on your laptop (no AWS needed)

Install once: **Node.js 22+**, **Docker Desktop**, **Python 3.12+**.

```powershell
# 1. Local DynamoDB (http://localhost:8000, browse it at http://localhost:8001)
docker compose up -d

# 2. Backend (Lambda handlers behind a local API Gateway on http://localhost:3000)
cd backend
copy .env.example .env
npm install
npm run db:create                # the table, with its 4 indexes and its stream
npm run db:seed -- --demo        # categories, demo accounts, a few incidents
npm run dev

# 3. Frontend (second terminal, http://localhost:5173)
cd frontend
copy .env.example .env
npm install
npm run dev
```

Demo accounts (created by the seed):

| Role | E-mail | Password |
|---|---|---|
| Admin | hamzaouimouhib@smartcity.tn | Admin@2026 |
| Operator | alouiamine@smartcity.tn (also elmabroukmaryem@, benzekrimeys@) | Operateur@2026 |
| Citizen | citoyen1@smartcity.tn (also 2, 3, 4) | Citoyen@2026 |

Frontend checks: `npm run lint` (0 errors, 0 warnings) and `npm run build`. Screenshots of every screen, desktop and mobile, are in `docs/screenshots/`.

The local server calls **the same Lambda handlers** as AWS. Photos go to `backend/.data/s3` through signed URLs, the upload triggers the photo Lambda like an S3 event would, and a poller reads the DynamoDB Local stream and calls the notifier, as the Lambda trigger does on AWS.

No Docker? `pip install "moto[server]"` then `moto_server -p 8000` replaces DynamoDB Local (data is lost when it stops; run `npm run db:seed -- --demo` again).

## 2. Tests

```powershell
cd backend
npm test        # 24 tests: business rules, API + failure cases against DynamoDB Local, template checks
```

The API tests create a temporary table, so your dev data is untouched. They are skipped if DynamoDB Local is not running.

## 3. Deploy to the AWS Academy Learner Lab

Install: **AWS CLI v2** and **AWS SAM CLI**.

1. Start the lab, open *AWS Details → AWS CLI: Show*, paste the three lines into `%UserProfile%\.aws\credentials` (they expire with the session).
2. From the project root:

```powershell
.\scripts\deploy.ps1 -Seed -Demo     # first time
.\scripts\deploy.ps1                 # after each change
```

The script builds and deploys the stack with SAM, builds the React app with the API URL, uploads it to the website bucket, seeds the table, and prints the API URL, website URL and CloudWatch dashboard. The JWT secret is generated once into `.jwt-secret` (git-ignored).

Then check the deployment and fill the "Vérification Learner Lab" section of Livrable 2:

```powershell
cd simulator
pip install -r requirements.txt
python aws_check.py check              # services reachable, LabRole on every function, 0 IAM role
python aws_check.py cost               # cost estimate
python simulate.py scenario --stack smartcity     # 20 duplicate reports -> 1 incident
python aws_check.py notifications      # notifications logged by the notifier Lambda
python simulate.py load --stack smartcity --users 50 --reports 300 --concurrency 20   # Livrable 7
```

To delete everything at the end of the semester: `sam delete --stack-name smartcity` (empty the two buckets first).

### Deploying by hand in the console (to learn)

`deploy-manual/` holds what you need to build the same platform click by click: `package-lambda.ps1` (the Lambda zip), `openapi.json` (the 24 routes to import into API Gateway), `photos-cors.json`, `stream-filter.json`, `web-bucket-policy.json` and `dashboard.json`. Replace `ACCOUNT_ID` in those files with your lab account number. Resources use fixed names (`SmartCity` table, `smartcity-*` functions, buckets and alarms), so the Boto3 checks work with `--manual`:

```powershell
python simulator/aws_check.py check --manual
```

## 4. Where each deliverable lives

| Livrable | What to show | Where |
|---|---|---|
| L1 Requirements | actors, rules, use cases | `docs/architecture.md`, cahier des charges |
| L2 AWS architecture | diagram, service justification, Learner Lab check, cost | `docs/architecture.md`, `aws_check.py check`, `aws_check.py cost` |
| L3 Database + API | single-table model, REST endpoints, validation, errors | `docs/data-model.md`, `docs/api.md`, `backend/src` |
| L4 Prototype | live end-to-end demo, mockups | local or deployed app, `docs/maquette/` |
| L5 Full AWS integration | S3 events, Streams, EventBridge, CloudWatch, Boto3 | `template.yaml`, `simulator/` |
| L6 Advanced features | priority + duplicates, two reports merged live | `docs/algorithms.md`, `simulate.py scenario` |
| L7 Tests and optimisation | unit/API/failure/load tests, monitoring, costs | `backend/test`, `simulate.py load`, CloudWatch dashboard |

## 5. Troubleshooting

| Problem | Fix |
|---|---|
| `Cannot reach DynamoDB at http://localhost:8000` | `docker compose up -d` (or `moto_server -p 8000`) |
| `ExpiredToken` / `InvalidClientTokenId` | the lab session ended: restart it and paste new credentials |
| `sam build` fails on the runtime | install Node.js 22 |
| Photos stay "Vérification en cours" locally | the backend must be running when you upload (it plays the S3 event) |
| CORS error in the browser | check `VITE_API_URL` in `frontend/.env` (no trailing slash) |
