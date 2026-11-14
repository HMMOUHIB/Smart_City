"""
Citizen simulator and load test for the Smart City API.

  python simulate.py scenario                 # the cahier demo: 20 reports of one street light + 30 other reports
  python simulate.py load --users 50 --reports 300 --concurrency 20

Target API: --api URL, or --stack NAME (reads ApiUrl from CloudFormation with Boto3), default http://localhost:3000.
"""
import argparse
import os
import random
import statistics
import sys
import threading
import time
import uuid
from collections import Counter
from concurrent.futures import ThreadPoolExecutor

import requests

# Pôle Technologique El Ghazala (TEK-UP), the "near the university" of the cahier example.
UNIVERSITY = (36.8936, 10.1873)
CLUSTER_TEXTS = [
    "Lampadaire cassé près de l'université",
    "Le lampadaire devant la fac ne marche plus",
    "Lampadaire en panne à côté de l'université, rue très sombre",
    "Éclairage public cassé devant l'université",
    "lampadaire université cassé depuis hier soir",
]
OTHER = {
    "ROAD": ["Nid de poule profond sur la chaussée", "Chaussée fissurée et affaissée", "Trou dangereux au milieu de la route"],
    "WASTE": ["Poubelles pleines non ramassées", "Dépôt sauvage de déchets", "Conteneur à ordures débordant"],
    "WATER_LEAK": ["Fuite d'eau importante sur le trottoir", "Canalisation cassée, l'eau coule", "Fuite d'eau devant l'immeuble"],
    "TRAFFIC": ["Feu de circulation en panne", "Panneau stop arraché", "Embouteillage permanent, feu déréglé"],
    "INFRASTRUCTURE": ["Banc public cassé dans le jardin", "Grille d'égout manquante", "Abribus vandalisé"],
    "STREETLIGHT": ["Lampadaire éteint depuis une semaine", "Éclairage défectueux dans la rue"],
}
ZONES = [(36.8008, 10.1800), (36.8092, 10.1406), (36.8420, 10.1720), (36.8580, 10.1640), (36.8625, 10.1956),
         (36.8380, 10.2400), (36.8183, 10.3050), (36.8782, 10.3247), (36.7531, 10.2189), (36.8101, 10.0956)]


def jitter(point, meters):
    d = meters / 111_000
    return round(point[0] + random.uniform(-d, d), 6), round(point[1] + random.uniform(-d, d), 6)


def resolve_api(args):
    if args.api:
        return args.api.rstrip("/")
    if args.stack:
        import boto3
        cfn = boto3.client("cloudformation", region_name=args.region)
        outputs = cfn.describe_stacks(StackName=args.stack)["Stacks"][0]["Outputs"]
        return next(o["OutputValue"] for o in outputs if o["OutputKey"] == "ApiUrl").rstrip("/")
    return "http://localhost:3000"


class Client:
    def __init__(self, api):
        self.api = api
        self.http = requests.Session()
        self.token = None

    def call(self, method, path, body=None):
        headers = {"Authorization": f"Bearer {self.token}"} if self.token else {}
        started = time.perf_counter()
        res = self.http.request(method, self.api + path, json=body, headers=headers, timeout=30)
        return res, (time.perf_counter() - started) * 1000

    def register(self, run, i):
        res, _ = self.call("POST", "/auth/register", {"name": f"Citoyen simulé {i}", "email": f"sim-{run}-{i}@sim.tn", "password": "Simulation@2026"})
        res.raise_for_status()
        self.token = res.json()["token"]
        return self


def cmd_scenario(args):
    api = resolve_api(args)
    run = uuid.uuid4().hex[:6]
    print(f"API {api} - run {run}")
    citizens = [Client(api).register(run, i) for i in range(args.citizens)]
    outcomes, cluster_incidents = Counter(), Counter()

    print(f"\n1) {args.cluster} citizens report the same broken street light near the university")
    for i in range(args.cluster):
        lat, lng = jitter(UNIVERSITY, 60)
        res, ms = citizens[i % len(citizens)].call("POST", "/reports", {
            "categoryCode": "STREETLIGHT", "severity": random.choice(["LOW", "MEDIUM"]),
            "description": random.choice(CLUSTER_TEXTS), "lat": lat, "lng": lng,
        })
        res.raise_for_status()
        body = res.json()
        outcomes[body["outcome"]] += 1
        cluster_incidents[body["incident"]["id"]] += 1
        score = body.get("similarity", {}).get("score")
        print(f"   report {i + 1:2d}: {body['outcome']:<8} -> {body['incident']['id']} ({body['incident']['reportCount']} reports, priority {body['incident']['priorityLevel']}){f'  similarity {score}' if score else ''}  {ms:.0f} ms")
    main_id, n = cluster_incidents.most_common(1)[0]
    print(f"   => {len(cluster_incidents)} incident(s) for {args.cluster} reports; {main_id} holds {n} of them")

    print(f"\n2) {args.others} other reports spread over Grand Tunis")
    for i in range(args.others):
        cat = random.choice(list(OTHER))
        lat, lng = jitter(random.choice(ZONES), 1500)
        res, _ = random.choice(citizens).call("POST", "/reports", {
            "categoryCode": cat, "severity": random.choice(["LOW", "MEDIUM", "HIGH"]),
            "description": random.choice(OTHER[cat]), "lat": lat, "lng": lng,
        })
        if res.status_code != 201:
            print("   error", res.status_code, res.text[:200])
            continue
        outcomes[res.json()["outcome"]] += 1
    print(f"   outcomes: {dict(outcomes)}")
    ok = len(cluster_incidents) == 1
    print(f"\n{'PASS' if ok else 'CHECK'}: the {args.cluster} street-light reports {'became ONE incident' if ok else f'are spread over {len(cluster_incidents)} incidents'}.")
    return 0 if ok else 1


def percentile(values, p):
    if not values:
        return 0
    values = sorted(values)
    k = (len(values) - 1) * p / 100
    f = int(k)
    return values[f] if f + 1 >= len(values) else values[f] + (values[f + 1] - values[f]) * (k - f)


def cmd_load(args):
    api = resolve_api(args)
    run = uuid.uuid4().hex[:6]
    print(f"Load test on {api}: {args.users} users, {args.reports} reports, concurrency {args.concurrency}")
    with ThreadPoolExecutor(args.concurrency) as pool:
        users = list(pool.map(lambda i: Client(api).register(run, i), range(args.users)))

    lat_by_op, status_counts, lock = {}, Counter(), threading.Lock()

    def one(i):
        c = users[i % len(users)]
        cat = random.choice(list(OTHER))
        lat, lng = jitter(random.choice(ZONES), 3000)
        for op, method, path, body in [
            ("preview", "POST", "/reports/preview", {"categoryCode": cat, "lat": lat, "lng": lng}),
            ("report", "POST", "/reports", {"categoryCode": cat, "severity": "MEDIUM", "description": random.choice(OTHER[cat]), "lat": lat, "lng": lng}),
            ("mine", "GET", "/reports/mine", None),
        ]:
            try:
                res, ms = c.call(method, path, body)
                code = res.status_code
            except requests.RequestException:
                code, ms = "network", None
            with lock:
                status_counts[code] += 1
                if ms is not None:
                    lat_by_op.setdefault(op, []).append(ms)

    started = time.perf_counter()
    with ThreadPoolExecutor(args.concurrency) as pool:
        list(pool.map(one, range(args.reports)))
    elapsed = time.perf_counter() - started
    total = sum(status_counts.values())
    errors = sum(v for k, v in status_counts.items() if k == "network" or (isinstance(k, int) and k >= 500))
    throttled = status_counts.get(429, 0)

    lines = [
        f"# Load test - {time.strftime('%Y-%m-%d %H:%M')}",
        f"\nAPI `{api}` - {args.users} users, {args.reports} report flows (preview + report + list), concurrency {args.concurrency}.\n",
        "| Operation | Requests | p50 (ms) | p95 (ms) | p99 (ms) | max (ms) |", "|---|---|---|---|---|---|",
    ]
    for op, values in lat_by_op.items():
        lines.append(f"| {op} | {len(values)} | {percentile(values, 50):.0f} | {percentile(values, 95):.0f} | {percentile(values, 99):.0f} | {max(values):.0f} |")
    lines += [
        f"\n- Total requests: {total} in {elapsed:.1f} s ({total / elapsed:.1f} req/s)",
        f"- HTTP codes: {dict(status_counts)}",
        f"- Error rate (5xx + network): {errors / total * 100:.2f} %  - throttled (429): {throttled}",
    ]
    report = "\n".join(lines)
    print("\n" + report)
    os.makedirs("results", exist_ok=True)
    with open("results/load_test.md", "w", encoding="utf-8") as f:
        f.write(report + "\n")
    print("\nSaved to results/load_test.md (paste it into Livrable 7).")
    return 0 if errors == 0 else 1


def main():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("command", choices=["scenario", "load"])
    p.add_argument("--api")
    p.add_argument("--stack")
    p.add_argument("--region", default="us-east-1")
    p.add_argument("--citizens", type=int, default=10)
    p.add_argument("--cluster", type=int, default=20)
    p.add_argument("--others", type=int, default=30)
    p.add_argument("--users", type=int, default=20)
    p.add_argument("--reports", type=int, default=100)
    p.add_argument("--concurrency", type=int, default=10)
    p.add_argument("--seed", type=int, help="random seed, to replay the same scenario")
    args = p.parse_args()
    if args.seed is not None:
        random.seed(args.seed)
    return {"scenario": cmd_scenario, "load": cmd_load}[args.command](args)


if __name__ == "__main__":
    sys.exit(main())
