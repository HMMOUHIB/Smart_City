#!/usr/bin/env bash
# Full deployment to the AWS Academy Learner Lab (macOS / Linux / Git Bash).
#   ./scripts/deploy.sh            # build + deploy + frontend
#   ./scripts/deploy.sh --seed     # first time: also categories and demo accounts
#   ./scripts/deploy.sh --seed --demo
set -euo pipefail
STACK="${STACK:-smartcity}"
REGION="${REGION:-us-east-1}"
SEED=false; DEMO=""
for a in "$@"; do
  case "$a" in --seed) SEED=true ;; --demo) DEMO="--demo" ;; esac
done
cd "$(dirname "$0")/.."

echo "== 1/5 Checking AWS credentials"
aws sts get-caller-identity --region "$REGION" >/dev/null || { echo "AWS credentials missing or expired"; exit 1; }

[ -f .jwt-secret ] || head -c 32 /dev/urandom | base64 | tr -d '\n' > .jwt-secret
SECRET="$(cat .jwt-secret)"

echo "== 2/5 sam build"
sam build

echo "== 3/5 sam deploy (stack $STACK, $REGION, LabRole)"
sam deploy --stack-name "$STACK" --region "$REGION" --parameter-overrides "JwtSecret=$SECRET"

out() { aws cloudformation describe-stacks --stack-name "$STACK" --region "$REGION" --query "Stacks[0].Outputs[?OutputKey=='$1'].OutputValue" --output text; }
API_URL="$(out ApiUrl)"; WEB_BUCKET="$(out WebBucketName)"; WEB_URL="$(out WebsiteUrl)"; TABLE="$(out TableName)"

echo "== 4/5 Building and uploading the React app"
echo "VITE_API_URL=$API_URL" > frontend/.env.production
(cd frontend && npm install --no-audit --no-fund && npm run build)
aws s3 sync frontend/dist "s3://$WEB_BUCKET" --delete --region "$REGION"

if $SEED; then
  echo "== 5/5 Seeding"
  (cd backend && TABLE_NAME="$TABLE" AWS_REGION="$REGION" node scripts/seed.js --aws $DEMO)
else
  echo "== 5/5 Seed skipped (add --seed the first time)"
fi

echo
echo "API      : $API_URL"
echo "Web app  : $WEB_URL"
echo "Table    : $TABLE"
echo "Dashboard: $(out DashboardUrl)"
