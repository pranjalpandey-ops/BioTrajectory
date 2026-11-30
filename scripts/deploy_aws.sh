#!/usr/bin/env bash
# BioTrajectory AWS Prototype Deployment Script (Bash)
# Deploys FastAPI backend, Amazon API Gateway, and Amazon DynamoDB table using AWS SAM.

set -euo pipefail

STACK_NAME="${1:-biotrajectory-prototype}"
REGION="${2:-us-east-1}"
ENVIRONMENT="${3:-production}"

echo "============================================================"
echo "     BioTrajectory AWS Serverless Deployment Assistant      "
echo "============================================================"
echo ""

# 1. Check AWS CLI
echo "[1/4] Checking AWS CLI installation..."
if ! command -v aws &> /dev/null; then
    echo "ERROR: AWS CLI is not installed or not in PATH."
    echo "Install instructions: https://aws.amazon.com/cli/"
    exit 1
fi
echo "  Found AWS CLI: $(aws --version)"

# 2. Check AWS Credentials
echo "[2/4] Validating AWS credentials..."
if ! aws sts get-caller-identity &> /dev/null; then
    echo "ERROR: AWS credentials are not configured or expired. Run 'aws configure'."
    exit 1
fi
ACCOUNT_ID=$(aws sts get-caller-identity --query "Account" --output text)
echo "  Authenticated with AWS Account: ${ACCOUNT_ID}"

# 3. Check SAM CLI
echo "[3/4] Checking AWS SAM CLI..."
if ! command -v sam &> /dev/null; then
    echo "ERROR: AWS SAM CLI is not installed or not in PATH."
    echo "Install instructions: https://docs.aws.amazon.com/serverless-application-model/latest/developerguide/install-sam-cli.html"
    exit 1
fi
echo "  Found SAM CLI: $(sam --version)"

# 4. Build and Deploy
echo "[4/4] Building and deploying stack '${STACK_NAME}' to region '${REGION}'..."
sam build --template template.yaml

sam deploy \
    --stack-name "${STACK_NAME}" \
    --region "${REGION}" \
    --capabilities CAPABILITY_IAM \
    --parameter-overrides Environment="${ENVIRONMENT}" \
    --resolve-s3 \
    --no-fail-on-empty-changeset

echo ""
echo "============================================================"
echo "       Deployment Completed Successfully!                   "
echo "============================================================"
echo "Next Steps for AWS Amplify Hosting:"
echo "1. Retrieve your API Gateway URL:"
echo "   aws cloudformation describe-stacks --stack-name ${STACK_NAME} --query 'Stacks[0].Outputs' --region ${REGION}"
echo "2. Connect repository to AWS Amplify Console."
echo "3. Add environment variable: VITE_API_URL=<API_GATEWAY_URL>"
echo "4. Amplify uses amplify.yml automatically."
