# BioTrajectory

BioTrajectory is an AI-powered healthcare intelligence and continuous biomarker tracking platform. It integrates vital health monitoring, trajectory forecasting, telemedicine consultations, emergency response QR profiles, live medical knowledge search, and clinical administration into a unified full-stack application.

---

## AWS Architecture & Deployment Overview

BioTrajectory's core health-reading and longitudinal trajectory workflow is built for cloud deployment on **Amazon Web Services (AWS)** using a serverless architecture designed for minimal latency, high availability, and compliance with the AWS Free Tier.

### System Architecture Diagram

```mermaid
flowchart TD
    subgraph Client ["Client Browser / Mobile PWA"]
        ReactApp["React 18 Single-Page Application (Vite)"]
        Dashboard["Patient Dashboard & Daily Reports"]
    end

    subgraph AWS ["Amazon Web Services (AWS)"]
        subgraph AmplifyHosting ["Frontend Hosting"]
            Amplify["AWS Amplify Hosting<br/>(amplify.yml build pipeline)"]
        end

        subgraph APIGatewayLayer ["API & Gateway"]
            APIGW["Amazon API Gateway (HTTP API v2)<br/>CORS enabled • Low Latency"]
        end

        subgraph ServerlessCompute ["Serverless Compute"]
            Lambda["AWS Lambda (Python 3.11)<br/>FastAPI ASGI Application via Mangum adapter"]
            AuthValidator["Token Authenticator<br/>(Firebase Auth + Cognito JWTs)"]
        end

        subgraph Persistence ["Persistence Layer"]
            DynamoDB[("Amazon DynamoDB<br/>Table: BioTrajectoryHealthReadings<br/>PK: userId | SK: readingKey")]
        end

        subgraph AI_Layer ["AI & Inference Options"]
            Bedrock["Amazon Bedrock (Optional Adapter)<br/>Claude 3 / Titan / Llama 3"]
        end
    end

    subgraph NonAWS ["External Services & Dependencies"]
        FirebaseAuth["Firebase Authentication<br/>(User accounts & session tokens)"]
        GroqAI["Groq Cloud API<br/>(qwen/qwen3.8-27b Assistant)"]
        NIHMedline["NIH MedlinePlus<br/>(Clinical Topics API)"]
        WHOGHO["WHO GHO API<br/>(Epidemiological OData)"]
        GTranslate["Google Cloud Translation<br/>(Runtime Hindi Engine)"]
    end

    ReactApp -->|Static Assets| Amplify
    Dashboard -->|Sign In / Get Token| FirebaseAuth
    Dashboard -->|HTTP REST Requests (Bearer Token)| APIGW
    APIGW --> Lambda
    Lambda --> AuthValidator
    AuthValidator -.->|Verify JWT| FirebaseAuth
    Lambda -->|Read/Write Readings & Trends| DynamoDB
    Lambda -.->|Optional AI Switch| Bedrock
    Lambda -->|Active AI Provider| GroqAI
    Lambda --> NIHMedline
    Lambda --> WHOGHO
    Lambda --> GTranslate
```

---

## Implemented vs. Planned AWS Capabilities

| Capability / Service | Status | Description & Verification |
| :--- | :--- | :--- |
| **DynamoDB Persistence** | **Implemented & Tested** | `DynamoDBReadingService` saves and retrieves readings partitioned by `userId`, calculating 7-point personal trends. Dual-mode fallback ensures seamless local execution when cloud credentials are unconfigured. |
| **FastAPI Lambda Handler** | **Implemented & Tested** | `Mangum` ASGI adapter in `backend/app/main.py` wraps FastAPI for serverless execution on AWS Lambda. |
| **API Gateway Integration** | **Implemented & Configured** | `template.yaml` configures HTTP API v2 with `$default` proxy integration, JWT headers, and CORS origins. |
| **Amplify Hosting Pipeline** | **Implemented & Configured** | `amplify.yml` defines the multi-phase frontend build, node caching, and SPA routing rewrites. |
| **Authorization Flow** | **Implemented & Tested** | Endpoints enforce user partition separation via verified Firebase tokens, Cognito User Pool tokens, or authenticated demo tokens. |
| **Deployment Automation** | **Implemented** | Automated deployment scripts (`scripts/deploy_aws.ps1`, `scripts/deploy_aws.sh`) validate prerequisites and run `sam build` / `sam deploy`. |
| **Amazon Bedrock Adapter** | **Implemented (Optional)** | `bedrock_service.py` provides an AWS-native AI adapter that can be activated by setting `AI_PROVIDER=bedrock`. |
| **Active Cloud Deployment** | **Awaiting AWS Account** | Ready to deploy once AWS account credentials (`aws configure`) or IAM roles are supplied. |
| **Full Cognito Migration** | **Planned / Documented** | Cognito User Pool validation is integrated in backend security; full user pool directory migration is documented for future phase. |

---

## AWS Deployment Guide

### Prerequisites
1. **AWS CLI v2** installed and configured:
   ```bash
   aws configure
   # Enter AWS Access Key ID, Secret Access Key, and Default Region (e.g. us-east-1)
   ```
2. **AWS SAM CLI** installed:
   ```bash
   sam --version
   ```
3. **Node.js 18+** and **Python 3.10+**.

---

### Step 1: Deploy Backend to AWS Lambda + API Gateway + DynamoDB

You can deploy using the automated deployment scripts or manually via SAM CLI.

#### Option A: Automated Script (Recommended)
- **Windows (PowerShell)**:
  ```powershell
  .\scripts\deploy_aws.ps1 -Region us-east-1 -StackName biotrajectory-prototype
  ```
- **macOS / Linux (Bash)**:
  ```bash
  chmod +x scripts/deploy_aws.sh
  ./scripts/deploy_aws.sh biotrajectory-prototype us-east-1 production
  ```

#### Option B: Manual SAM Commands
```bash
# 1. Build serverless artifacts
sam build --template template.yaml

# 2. Deploy guided stack (prompts for stack name, region, and IAM permissions)
sam deploy --guided
```

Once deployment completes, CloudFormation outputs the **`HttpApiUrl`** (e.g., `https://abcdef123.execute-api.us-east-1.amazonaws.com`). Note this URL for the frontend.

---

### Step 2: Deploy Frontend to AWS Amplify Hosting

1. Log into the [AWS Management Console](https://console.aws.amazon.com/amplify).
2. Choose **AWS Amplify** -> **New app** -> **Host web app**.
3. Connect your Git repository (GitHub, CodeCommit, or GitLab).
4. Amplify will automatically detect the root `amplify.yml` build specification.
5. In **Environment Variables**, configure:
   - `VITE_API_URL`: Your Amazon API Gateway URL from Step 1 (e.g., `https://abcdef123.execute-api.us-east-1.amazonaws.com`).
   - `VITE_FIREBASE_API_KEY`: Your Firebase client API key.
   - `VITE_FIREBASE_PROJECT_ID`: Your Firebase project ID.
   - `VITE_FIREBASE_AUTH_DOMAIN`: Your Firebase Auth domain.
6. Click **Save and Deploy**. AWS Amplify will build and provision the single-page application with a globally distributed CDN URL.

---

## Environment Variables Reference

### Frontend Configuration (`frontend/.env`)
| Variable | Required | Default / Description |
| :--- | :--- | :--- |
| `VITE_API_URL` / `VITE_API_BASE_URL` | **Yes** | URL of the backend API (Local `http://localhost:8000` or API Gateway URL). |
| `VITE_FIREBASE_API_KEY` | Yes | Firebase web API key for client-side authentication. |
| `VITE_FIREBASE_AUTH_DOMAIN` | Yes | Firebase project auth domain. |
| `VITE_FIREBASE_PROJECT_ID` | Yes | Firebase project ID (e.g., `biotrack-e4344`). |
| `VITE_FIREBASE_STORAGE_BUCKET` | Optional | Firebase Cloud Storage bucket. |
| `VITE_FIREBASE_APP_ID` | Yes | Firebase Web App ID. |

### Backend Configuration (`backend/.env` or Lambda Environment)
| Variable | Required | Default / Description |
| :--- | :--- | :--- |
| `AWS_REGION` | **Yes** | AWS region (e.g., `us-east-1`). |
| `DYNAMODB_TABLE_NAME` | **Yes** | Target table name (`BioTrajectoryHealthReadings`). |
| `DYNAMODB_ENDPOINT_URL` | Optional | Set to `http://localhost:8000` for DynamoDB Local testing. Leave unset in production. |
| `AI_PROVIDER` | Optional | `groq` (default) or `bedrock`. |
| `BEDROCK_MODEL_ID` | Optional | Amazon Bedrock model ID (e.g. `anthropic.claude-3-haiku-20240307-v1:0`). |
| `COGNITO_USER_POOL_ID` | Optional | Amazon Cognito User Pool ID for optional native Cognito token validation. |
| `COGNITO_APP_CLIENT_ID` | Optional | Amazon Cognito App Client ID. |
| `GROQ_API_KEY` | Yes (if Groq) | Groq Cloud API key for primary AI Health Assistant. |
| `GROQ_MODEL` | Optional | `qwen/qwen3.8-27b` |
| `FIREBASE_PROJECT_ID` | Yes | Firebase project ID used for token signature validation. |
| `FIREBASE_CREDENTIALS_PATH` | Optional | Path to service account JSON (or set `FIREBASE_CREDENTIALS_JSON`). |
| `GOOGLE_TRANSLATE_API_KEY` | Optional | Google Cloud Translation API key for dynamic Hindi language support. |

---

## AWS Cost Monitoring & Free Tier Guidelines

This architecture is optimized for minimal cost and is fully compliant with the **AWS Free Tier**:

1. **Amazon DynamoDB**:
   - Free Tier includes **25 GB** of data storage, **25 Provisioned Write Capacity Units (WCU)**, and **25 Provisioned Read Capacity Units (RCU)**.
   - With the On-Demand (`PAY_PER_REQUEST`) billing mode configured in `template.yaml`, you pay only for actual read/write requests, with no idle hourly charges.
2. **AWS Lambda**:
   - Free Tier includes **1,000,000 free requests per month** and **3.2 million seconds of compute time** per month.
3. **Amazon API Gateway (HTTP API v2)**:
   - Includes **1,000,000 calls per month** free for the first 12 months.
4. **AWS Amplify Hosting**:
   - Free Tier includes **1,000 build minutes per month** and **15 GB served per month** for 12 months.

> [!TIP]
> **Recommended Cost Safety Alert**: In the AWS Billing Console, create an **AWS Budget** set to **\$1.00 USD/month** with an email notification alert. This provides immediate notification if usage ever exceeds the Free Tier limits.

---

## Non-AWS Services & Dependencies

The following third-party or multi-cloud services remain part of BioTrajectory's current operational stack:

1. **Firebase Authentication**:
   - Retained as the primary sign-in and session management service to avoid disruptive migration of existing user accounts and doctor profiles. The backend validates Firebase JWTs seamlessly alongside optional Amazon Cognito tokens.
2. **Groq Cloud API**:
   - Serves as the primary large language model provider (`qwen/qwen3.8-27b`) for the AI Health Assistant. An Amazon Bedrock adapter is provided in `backend/app/services/bedrock_service.py` for organizations desiring an all-AWS AI pipeline.
3. **Google Cloud Translation**:
   - Powers the dynamic server-side English-to-Hindi medical content translation engine.
4. **U.S. National Library of Medicine (NIH / MedlinePlus)**:
   - Live query of peer-reviewed clinical health topics.
5. **World Health Organization (WHO / GHO)**:
   - Live epidemiological surveillance indicators.
6. **Google Meet API (REST API v2)**:
   - Genuine doctor-authenticated video consultation spaces via OAuth 2.0 (`spaces.create`).
7. **Google Maps Platform (Places API & Geocoding API)**:
   - Live discovery of nearby verified clinics, urgent care centers, licensed physicians, and pharmacies with Google Maps Directions.

---

## Find Nearby Care & Google Maps Platform Setup

The **Find Nearby Care** directory enables patients and public visitors to search for nearby verified healthcare facilities, doctors, and pharmacies with turn-by-turn Google Maps navigation.

### Required Google Cloud Platform APIs
In your [Google Cloud Console](https://console.cloud.google.com/google/maps-apis/overview):
1. **Places API** (Nearby Search & Text Search for clinics, doctors, pharmacies)
2. **Geocoding API** (Converts user-entered cities, addresses, and postal codes into coordinates)
3. **Maps JavaScript API** (Optional browser vector map rendering)

### Security & Key Restrictions
BioTrajectory adheres to strict separation between server-side secret keys and browser-safe public keys:

1. **Backend Server-Side Key (`GOOGLE_MAPS_API_KEY`)**:
   - Stored in `backend/.env`.
   - Used exclusively by FastAPI to execute Places API and Geocoding queries.
   - **Never** exposed through `VITE_*` variables or frontend bundles.
   - Recommended restriction: **IP addresses** of your backend servers or AWS Lambda NAT Gateway.

2. **Frontend Client Key (`VITE_GOOGLE_MAPS_API_KEY`)**:
   - Stored in `frontend/.env`.
   - Used in the browser for vector map rendering.
   - **Must be restricted by HTTP referrer** in Google Cloud Console:
     - `http://localhost:5173/*`
     - `https://your-production-domain.com/*`
   - If unconfigured, the application gracefully provides an accessible, fully interactive map and direct one-click Google Maps Directions links without breaking.

### Fee Transparency & Clinical Accuracy
- Providers are **never** labeled "low-cost" or "affordable" unless verified by an authoritative source.
- Standard fee indicator states **"Contact for fees"** to prevent misleading patients.
- All listings provide a direct disclaimer that availability and credentials must be confirmed directly with the provider.

---

## Grounded AI Health Assistant (RAG & Safety Architecture)

The BioTrajectory AI Health Assistant is an evidence-based consumer health information assistant built on the FastAPI backend and Groq LLM inference:

### 1. Retrieval-Augmented Generation (RAG)
- **MedlinePlus Web Service**: Real-time consumer health topic search querying the official National Library of Medicine (NLM / NIH) API (`https://wsearch.nlm.nih.gov/ws/query`). Enforces NLM rate limits (max 3 req/sec) and in-memory TTL caching.
- **MedQuAD Supplementary Knowledge Base**: Curated and importable Q&A repository derived from 12 NIH institutes (NHLBI, NIDDK, CDC, NIAMS, NINDS). Preserves source metadata, question, answer, and public domain license. Entries lacking answer text are strictly skipped during ingestion.
- **Strict Grounding**: The backend injects retrieved source passages into the Groq prompt. Responses cite sources in brackets (e.g. `[MedlinePlus]` or `[NHLBI]`).
- **Transparent No-Source Fallback**: If retrieval finds no suitable verified source (e.g. nonsensical or obscure queries), the assistant explicitly states that no verified medical source was found and directs the user to consult a clinician, rather than hallucinating an answer.
- **Attribution & Non-Endorsement**: Clear attribution to MedlinePlus / NIH is displayed alongside citations. Explicitly disclaims that neither MedlinePlus nor NIH endorses BioTrajectory.

### 2. Clinical Safety & Emergency Escalation
- **Emergency Red Flag Detection**: Immediate life-saving escalation for cardiac emergencies, respiratory distress, stroke (F.A.S.T.), acute hemorrhage, anaphylaxis, severe hypertensive crises, and mental health crises (988 Suicide & Crisis Lifeline / 911 / 112).
- **Unsafe Request Refusal**: Strictly refuses requests demanding definitive medical diagnoses ("Diagnose me"), prescriptions ("Prescribe antibiotics"), specific drug dosages ("How many mg should I take"), or fabricated laboratory results.
- **Conspicuous Medical Disclaimer**: Displayed with every response, advising consultation with a qualified doctor.
- **Privacy & Ephemeral Mode**: Symptom queries can be processed ephemerally without persisting to database history. Raw chat text and health details are never logged to console or logs.

### 3. Infermedica Clinical Triage Integration (Optional)
- Backend-only integration with Infermedica API v3 (`/v3/parse` and `/v3/triage`).
- Minimizes data sent (only age, biological sex, and symptom phrase).
- When credentials (`INFERMEDICA_APP_ID`, `INFERMEDICA_APP_KEY`) are unconfigured, transparently returns an unconfigured status notice. **Never** fakes or imitates triage output.

### 4. HealthSearchQA Evaluation Suite
- Run the automated evaluation suite using consumer health queries from HealthSearchQA:
  ```bash
  cd backend
  python eval_grounded_chat.py
  ```
- Covers: source citations, fallback when no source exists, refusal of unsafe diagnosis/prescriptions, emergency escalation, and missing configuration resilience.

---

## Local Verification & Development

### 1. Install Dependencies
```bash
npm install
npm --prefix frontend install
cd backend && pip install -r requirements.txt
```

### 2. Run Local Verification Suite
```bash
# Verify backend DynamoDB reading and trend endpoints
cd backend
python -m pytest tests/ -v
# Or run direct API test script:
python test_readings_api.py

# Verify frontend production build
cd ../frontend
npm run build
```

### 3. Run Applications Locally
```bash
# Terminal 1: Backend
npm run dev:backend

# Terminal 2: Frontend
npm run dev:frontend
```

---

## Medical & Regulatory Notice

> [!IMPORTANT]
> **Educational & Trajectory Analysis Only**: BioTrajectory is an educational platform and research prototype designed for personalized health trend monitoring. It does not provide clinical diagnoses, formal medical advice, or prescriptions. All demonstration data utilized in tests and prototypes consists of synthetic, non-identifiable biomarker logs. Always consult a licensed healthcare professional for medical emergencies or diagnosis.
