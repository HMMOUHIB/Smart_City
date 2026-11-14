# Smart City · Incident & Resource Management — Mockups

High-fidelity mockups of **Smart City**, the incident reporting platform for Greater Tunis built for the *Cloud deployment project* at TEK-UP (AWS Learner Lab, 100 % serverless).

Citizens report a broken streetlight, a water leak or a damaged road with a photo. The city sorts every incident by priority, merges duplicates and follows each repair through a strict six-step lifecycle.

![Smart City](images/01-hero.jpg)

## Citizen space

**Report a problem in under a minute.** Three steps: category and severity, position on the map, photo and description. A report close to a known incident joins it instead of creating a duplicate.

![Report a problem](images/02-citizen-report.jpg)

**Follow every step until the repair.** Each card shows the category illustration, status, priority and progress. The citizen is notified at every change.

![My incidents and notifications](images/03-citizen-tracking.jpg)

## Operator space

**Process incidents in order.** A Kanban board with one column per lifecycle step; only the next column accepts a card, by mouse or keyboard. The incident sheet explains the priority score factor by factor.

![Operator board](images/04-operator-board.jpg)

**The whole city in 3D.** An interactive isometric SVG city: drag, zoom from 100 to 500 % and click a pin to open its incident.

![3D city](images/05-3d-city.jpg)

## Administration

Dashboard with volumes, resolution time and areas under pressure, category weights and user management.

![Administration](images/06-admin.jpg)

## Mobile

Designed from 375 px: floating bottom navigation, large touch targets, GPS position and camera upload.

![Mobile](images/07-mobile.jpg)

## Design system

"Porcelaine": one set of tokens for colours, radii, shadows and motion. Each incident category has its own pastel tone and a hand-drawn SVG illustration.

![Design system](images/08-design-system.jpg)

## Stack

| Layer | Technologies |
|---|---|
| Front-end | React 19, Vite, Tailwind CSS v4, Radix UI, TanStack Query and Table, Motion, dnd-kit, MapLibre GL, deck.gl |
| Back-end | Node.js 22 on AWS Lambda (6 functions), API Gateway REST (24 routes) |
| Data and events | DynamoDB single table with Streams, S3 (private photos with pre-signed URLs), EventBridge |
| Operations | AWS SAM, CloudWatch logs, metrics and alarms, Python Boto3 scripts |

The interface is available in **English and French**.

## Files

- `images/` — the eight boards, 3200 × 2000 px
- `Smart-City-Mockups.pdf` — all boards in one PDF

---

Team: Mouhib Hamzaoui (application development), Amine Aloui, Maryem Elmabrouk, Meys Ben Zekri · TEK-UP University, class ING-4-J-CIM-A.
