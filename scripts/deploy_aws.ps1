<#
.SYNOPSIS
    BioTrajectory AWS Prototype Deployment Script (PowerShell)
    Deploys the FastAPI backend, Amazon API Gateway, and Amazon DynamoDB table using AWS SAM.

.DESCRIPTION
    This script checks for the AWS CLI and SAM CLI, validates your AWS credentials,
    and guides you through deploying the serverless infrastructure for BioTrajectory.
    Resources created:
      - Amazon DynamoDB Table: BioTrajectoryHealthReadings (PAY_PER_REQUEST, within AWS Free Tier)
      - AWS Lambda Function: BioTrajectoryFastAPIFunction (FastAPI + Mangum ASGI handler)
      - Amazon API Gateway: HTTP API v2 with CORS
#>

param(
    [string]$StackName = "biotrajectory-prototype",
    [string]$Region = "us-east-1",
    [string]$Environment = "production",
    [switch]$ValidateOnly,
    [switch]$SkipBuild
)

$ErrorActionPreference = "Stop"

Write-Host "============================================================" -ForegroundColor Cyan
Write-Host "     BioTrajectory AWS Serverless Deployment Assistant      " -ForegroundColor Cyan
Write-Host "============================================================" -ForegroundColor Cyan
Write-Host ""

# 1. Check for AWS CLI
Write-Host "[1/5] Checking AWS CLI installation..." -ForegroundColor Yellow
$awsInstalled = Get-Command "aws" -ErrorAction SilentlyContinue
if (-not $awsInstalled) {
    Write-Host "ERROR: AWS CLI was not found on your system PATH." -ForegroundColor Red
    Write-Host "Please install AWS CLI v2: https://aws.amazon.com/cli/" -ForegroundColor Gray
    Write-Host "Then configure credentials via 'aws configure'." -ForegroundColor Gray
    exit 1
}
Write-Host "  Found AWS CLI at: $($awsInstalled.Source)" -ForegroundColor Green

# 2. Check AWS Credentials
Write-Host "[2/5] Validating AWS identity and credentials..." -ForegroundColor Yellow
try {
    $identity = aws sts get-caller-identity --output json | ConvertFrom-Json
    Write-Host "  Authenticated as AWS Account: $($identity.Account)" -ForegroundColor Green
    Write-Host "  ARN: $($identity.Arn)" -ForegroundColor Green
} catch {
    Write-Host "ERROR: Unable to authenticate with AWS. Please check your credentials or run 'aws configure'." -ForegroundColor Red
    exit 1
}

# 3. Check for AWS SAM CLI
Write-Host "[3/5] Checking AWS SAM CLI..." -ForegroundColor Yellow
$samInstalled = Get-Command "sam" -ErrorAction SilentlyContinue
if (-not $samInstalled) {
    Write-Host "ERROR: AWS SAM CLI is required to build and deploy template.yaml." -ForegroundColor Red
    Write-Host "Please install AWS SAM CLI: https://docs.aws.amazon.com/serverless-application-model/latest/developerguide/install-sam-cli.html" -ForegroundColor Gray
    exit 1
}
Write-Host "  Found SAM CLI at: $($samInstalled.Source)" -ForegroundColor Green

# 4. Review Resources and Cost Implications
Write-Host "[4/5] Target AWS Infrastructure & Cost Review:" -ForegroundColor Yellow
Write-Host "  - DynamoDB Table: BioTrajectoryHealthReadings" -ForegroundColor White
Write-Host "    Billing Mode: PAY_PER_REQUEST (On-Demand). Eligible for AWS Free Tier (25 GB storage free)." -ForegroundColor Gray
Write-Host "  - AWS Lambda: BioTrajectoryFastAPIFunction (FastAPI + Mangum)" -ForegroundColor White
Write-Host "    Memory: 512 MB. 1 Million free requests/month and 3.2M seconds compute in Free Tier." -ForegroundColor Gray
Write-Host "  - API Gateway: HTTP API v2 ($default route, CORS enabled)" -ForegroundColor White
Write-Host "    Low-latency HTTP API; first 1 million calls/month free for 12 months." -ForegroundColor Gray
Write-Host "  - Stack Name: $StackName (Region: $Region)" -ForegroundColor White
Write-Host ""

if ($ValidateOnly) {
    Write-Host "Running template validation only..." -ForegroundColor Cyan
    sam validate --template template.yaml
    Write-Host "Template is valid. Exiting as requested by -ValidateOnly." -ForegroundColor Green
    exit 0
}

# 5. Build and Deploy
Write-Host "[5/5] Building SAM application..." -ForegroundColor Yellow
if (-not $SkipBuild) {
    sam build --template template.yaml
    if ($LASTEXITCODE -ne 0) {
        Write-Host "ERROR: SAM build failed." -ForegroundColor Red
        exit 1
    }
}

Write-Host "Deploying stack '$StackName' to AWS region '$Region'..." -ForegroundColor Cyan
sam deploy `
    --stack-name $StackName `
    --region $Region `
    --capabilities CAPABILITY_IAM `
    --parameter-overrides Environment=$Environment `
    --resolve-s3 `
    --no-fail-on-empty-changeset

if ($LASTEXITCODE -eq 0) {
    Write-Host ""
    Write-Host "============================================================" -ForegroundColor Green
    Write-Host "       Deployment Completed Successfully!                   " -ForegroundColor Green
    Write-Host "============================================================" -ForegroundColor Green
    Write-Host ""
    Write-Host "Next Steps for AWS Amplify Hosting:" -ForegroundColor Yellow
    Write-Host "1. Fetch your API Gateway URL from CloudFormation outputs:" -ForegroundColor Gray
    Write-Host "   aws cloudformation describe-stacks --stack-name $StackName --query 'Stacks[0].Outputs' --region $Region" -ForegroundColor Gray
    Write-Host "2. Connect your repository to AWS Amplify Hosting via the AWS Console." -ForegroundColor Gray
    Write-Host "3. In Amplify Console -> Environment Variables, add:" -ForegroundColor Gray
    Write-Host "   VITE_API_URL = <Your API Gateway URL above>" -ForegroundColor Gray
    Write-Host "4. Deploy will automatically follow the specifications in amplify.yml." -ForegroundColor Gray
} else {
    Write-Host "ERROR: SAM deployment failed. Check CloudFormation logs." -ForegroundColor Red
    exit 1
}
