"""
Boto3 administration script for the Smart City stack.

  python aws_check.py check            # Learner Lab verification (Livrable 2): services, LabRole, resources
  python aws_check.py stats            # incident counts by status, read straight from DynamoDB
  python aws_check.py notifications    # notifications "sent" (logged) by the notifier Lambda
  python aws_check.py cost             # order-of-magnitude monthly cost estimate

Options: --stack smartcity  --region us-east-1  --endpoint http://localhost:8000 (stats on DynamoDB Local)
         --manual  resources created by hand in the console (deploy-manual guide): no CloudFormation stack,
                   resources found by their fixed names (smartcity-*, table SmartCity)
"""
import argparse
import json
import sys
import time
from collections import Counter

import boto3
from botocore.exceptions import BotoCoreError, ClientError

LIFECYCLE = ["PENDING", "REVIEWED", "ASSIGNED", "IN_PROGRESS", "RESOLVED", "CLOSED", "MERGED"]


def session(args):
    return boto3.session.Session(region_name=args.region)


def stack_outputs(sess, stack):
    cfn = sess.client("cloudformation")
    out = cfn.describe_stacks(StackName=stack)["Stacks"][0].get("Outputs", [])
    return {o["OutputKey"]: o["OutputValue"] for o in out}


def stack_resources(sess, stack):
    cfn = sess.client("cloudformation")
    pages = cfn.get_paginator("list_stack_resources").paginate(StackName=stack)
    return [r for p in pages for r in p["StackResourceSummaries"]]


MANUAL_FUNCTIONS = ["smartcity-auth", "smartcity-incidents", "smartcity-admin",
                    "smartcity-photo", "smartcity-notifier", "smartcity-priority"]


def deployment(sess, args):
    """Names and URLs of the deployed resources, from the SAM stack or from the manual naming convention."""
    if not args.manual:
        outputs = stack_outputs(sess, args.stack)
        resources = stack_resources(sess, args.stack)
        by_type = Counter(r["ResourceType"] for r in resources)
        return {
            "functions": [r["PhysicalResourceId"] for r in resources if r["ResourceType"] == "AWS::Lambda::Function"],
            "notifier": next(r["PhysicalResourceId"] for r in resources if r["LogicalResourceId"] == "NotifierFunction"),
            "table": outputs["TableName"], "api_url": outputs["ApiUrl"], "website": outputs["WebsiteUrl"],
            "photos_bucket": outputs["PhotosBucketName"], "alarm_prefix": args.stack,
            "rules": by_type.get("AWS::Events::Rule", 0), "log_groups": by_type.get("AWS::Logs::LogGroup", 0),
            "iam_roles": by_type.get("AWS::IAM::Role", 0), "by_type": dict(sorted(by_type.items())),
        }
    account = sess.client("sts").get_caller_identity()["Account"]
    region = args.region
    apis = [a for a in sess.client("apigateway").get_rest_apis(limit=500)["items"] if a["name"] == "smartcity-api"]
    if not apis:
        raise SystemExit("No REST API named smartcity-api in this region (step 6 of the guide).")
    lam = sess.client("lambda")
    priority_arn = lam.get_function_configuration(FunctionName="smartcity-priority")["FunctionArn"]
    rules = sess.client("events").list_rule_names_by_target(TargetArn=priority_arn)["RuleNames"]
    groups = sess.client("logs").describe_log_groups(logGroupNamePrefix="/aws/lambda/smartcity-")["logGroups"]
    return {
        "functions": MANUAL_FUNCTIONS, "notifier": "smartcity-notifier", "table": args.table or "SmartCity",
        "api_url": f"https://{apis[0]['id']}.execute-api.{region}.amazonaws.com/dev",
        "website": f"http://smartcity-web-{account}.s3-website-{region}.amazonaws.com",
        "photos_bucket": f"smartcity-photos-{account}", "alarm_prefix": "smartcity",
        "rules": len(rules),
        "log_groups": f"{len(groups)} (retention: " + ", ".join(sorted({str(g.get('retentionInDays', 'never expire')) for g in groups})) + ")",
        "iam_roles": None, "by_type": None,
    }


def probe(name, fn):
    try:
        detail = fn()
        return (name, "OK", detail or "")
    except (ClientError, BotoCoreError) as e:
        code = getattr(e, "response", {}).get("Error", {}).get("Code", type(e).__name__)
        return (name, "FAILED", code)


def cmd_check(args):
    sess = session(args)
    ident = sess.client("sts").get_caller_identity()
    print(f"Account : {ident['Account']}\nIdentity: {ident['Arn']}\nRegion  : {args.region}")
    if args.region not in ("us-east-1", "us-west-2"):
        print("WARNING: the Learner Lab only allows us-east-1 and us-west-2")

    d = deployment(sess, args)
    functions, table = d["functions"], d["table"]
    lam = sess.client("lambda")

    rows = [
        probe("AWS Lambda", lambda: f"{len(functions)} functions, runtime " + ", ".join(sorted({lam.get_function_configuration(FunctionName=f)['Runtime'] for f in functions}))),
        probe("Amazon API Gateway", lambda: d["api_url"]),
        probe("Amazon DynamoDB", lambda: (lambda t: f"{t['TableName']} ({t['TableStatus']}, {t['BillingModeSummary']['BillingMode']}, {len(t.get('GlobalSecondaryIndexes', []))} GSI)")(sess.client("dynamodb").describe_table(TableName=table)["Table"])),
        probe("DynamoDB Streams", lambda: sess.client("dynamodb").describe_table(TableName=table)["Table"]["StreamSpecification"]["StreamViewType"]),
        probe("Amazon S3 (photos)", lambda: sess.client("s3").head_bucket(Bucket=d["photos_bucket"]) and d["photos_bucket"]),
        probe("Amazon S3 (website)", lambda: d["website"]),
        probe("Amazon EventBridge", lambda: f"{d['rules']} scheduled rule(s)"),
        probe("Amazon CloudWatch Logs", lambda: f"{d['log_groups']} log groups"),
        probe("Amazon CloudWatch Alarms", lambda: ", ".join(f"{a['AlarmName']}={a['StateValue']}" for a in sess.client("cloudwatch").describe_alarms(AlarmNamePrefix=d["alarm_prefix"])["MetricAlarms"])),
    ]

    roles = {f: lam.get_function_configuration(FunctionName=f)["Role"].split("/")[-1] for f in functions}
    print("\n### Vérification Learner Lab\n")
    print("| Service | Accessible | Détail |\n|---|---|---|")
    for name, status, detail in rows:
        print(f"| {name} | {'✅' if status == 'OK' else '❌ ' + status} | {detail} |")
    print("\n| Contrôle IAM | Résultat |\n|---|---|")
    if d["iam_roles"] is not None:
        print(f"| Rôles IAM créés par la stack | {d['iam_roles']} |")
    else:
        print("| Rôles IAM créés | 0 (déploiement manuel : chaque fonction choisit LabRole) |")
    print(f"| Fonctions utilisant LabRole | {sum(1 for r in roles.values() if r == 'LabRole')}/{len(roles)} |")
    if d["by_type"]:
        print(f"\nRessources de la stack: {d['by_type']}")
    return 0 if all(s == "OK" for _, s, _ in rows) and set(roles.values()) == {"LabRole"} else 1


def table_name(args, sess):
    if args.table:
        return args.table
    return "SmartCity" if args.manual else stack_outputs(sess, args.stack)["TableName"]


def cmd_stats(args):
    sess = session(args)
    kwargs = {"endpoint_url": args.endpoint} if args.endpoint else {}
    if args.endpoint:
        kwargs.update(aws_access_key_id="local", aws_secret_access_key="local")
    ddb = sess.client("dynamodb", **kwargs)
    name = args.table or ("SmartCity" if args.endpoint else table_name(args, sess))
    counts, by_cat, reports = {}, Counter(), 0
    for status in LIFECYCLE:
        n = 0
        for page in ddb.get_paginator("query").paginate(
            TableName=name, IndexName="GSI2", KeyConditionExpression="GSI2PK = :pk",
            ExpressionAttributeValues={":pk": {"S": f"STATUS#{status}"}},
            ProjectionExpression="categoryLabel, reportCount",
        ):
            for item in page["Items"]:
                n += 1
                by_cat[item.get("categoryLabel", {}).get("S", "?")] += 1
                reports += int(item.get("reportCount", {}).get("N", "0"))
        counts[status] = n
    print(f"Table {name}")
    for s, n in counts.items():
        print(f"  {s:<12} {n}")
    print(f"  {'TOTAL':<12} {sum(v for k, v in counts.items() if k != 'MERGED')}  ({reports} citizen reports)")
    print("By category:", dict(by_cat.most_common()))


def cmd_notifications(args):
    sess = session(args)
    fn = "smartcity-notifier" if args.manual else deployment(sess, args)["notifier"]
    logs = sess.client("logs")
    start = int((time.time() - args.minutes * 60) * 1000)
    events = logs.filter_log_events(logGroupName=f"/aws/lambda/{fn}", startTime=start, filterPattern='{ $.msg = "notification.sent" }')["events"]
    print(f"{len(events)} notification(s) in the last {args.minutes} min (channel LOG, real e-mail/SMS blocked in the Learner Lab):")
    for e in events[-args.limit:]:
        m = json.loads(e["message"])
        print(f"  {m['ts'][:19]}  {m['userId']:<14} {m.get('kind', ''):<12} {m.get('message', '')}")


def cmd_cost(args):
    # Order of magnitude only. Public on-demand prices for us-east-1; check aws.amazon.com/pricing before quoting.
    r = args.requests
    price = {
        "API Gateway REST (3.50 $ / million requests)": r * 3.5 / 1e6,
        "Lambda requests (0.20 $ / million)": r * 1.4 * 0.2 / 1e6,  # +40%: stream, S3 and schedule invocations
        "Lambda compute (256 MB, ~120 ms avg)": r * 1.4 * 0.25 * 0.12 * 0.0000166667,
        "DynamoDB on-demand (~6 reads + 2 writes / request)": r * (6 * 0.125 + 2 * 0.625) / 1e6,
        "S3 photos (1 GB stored + PUT/GET)": 0.023 + r * 0.1 * (0.005 / 1000 + 0.0004 / 1000),
        "CloudWatch Logs (~1 KB / request ingested)": r * 1e-6 * 0.5,
        "CloudWatch custom EMF metrics (~15 series)": 15 * 0.30,
        "CloudWatch alarms (4)": 4 * 0.10,
    }
    total = sum(price.values())
    print(f"Estimated monthly cost for {r:,} API requests/month (Learner Lab credit is usually 50-100 $):\n")
    for k, v in price.items():
        print(f"  {k:<58} {v:8.2f} $")
    print(f"  {'TOTAL':<58} {total:8.2f} $")
    print("\nDashboard: first 3 dashboards free. Free tier not counted. The fixed part (metrics, alarms) dominates at student volume.")


def main():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("command", choices=["check", "stats", "notifications", "cost"])
    p.add_argument("--stack", default="smartcity")
    p.add_argument("--manual", action="store_true", help="resources created by hand (no CloudFormation stack)")
    p.add_argument("--region", default="us-east-1")
    p.add_argument("--table")
    p.add_argument("--endpoint", help="DynamoDB Local endpoint, e.g. http://localhost:8000")
    p.add_argument("--minutes", type=int, default=60)
    p.add_argument("--limit", type=int, default=30)
    p.add_argument("--requests", type=int, default=100_000, help="API requests per month for the cost estimate")
    args = p.parse_args()
    try:
        return {"check": cmd_check, "stats": cmd_stats, "notifications": cmd_notifications, "cost": cmd_cost}[args.command](args) or 0
    except (ClientError, BotoCoreError) as e:
        print(f"AWS error: {e}\nAre the Learner Lab credentials in ~/.aws/credentials still valid? (sessions expire after a few hours)")
        return 2


if __name__ == "__main__":
    sys.exit(main())
