"""
BioTrajectory Backend Configuration
Core settings and environment variable management.
"""

import os
from pathlib import Path
from typing import List, Optional
from dotenv import load_dotenv

# Base backend directory
BASE_DIR = Path(__file__).resolve().parent.parent.parent

# Load .env file
load_dotenv(BASE_DIR / ".env")


class Settings:
    # Project Info
    PROJECT_NAME: str = "BioTrajectory Health Assistant Backend"
    VERSION: str = "1.0.0"

    # Default to production so verification bypass is never enabled accidentally.
    ENVIRONMENT: str = os.getenv(
        "ENVIRONMENT", "production"
    ).strip().lower()

    # Development-only doctor email verification bypass
    SKIP_DOCTOR_EMAIL_VERIFICATION: bool = (
        os.getenv(
            "SKIP_DOCTOR_EMAIL_VERIFICATION", "false"
        ).strip().lower() == "true"
    )

    # Server Bindings
    HOST: str = os.getenv("HOST", "0.0.0.0")
    PORT: int = int(os.getenv("PORT", "8000"))

    # Groq API Configuration
    GROQ_API_KEY: str = os.getenv(
        "GROQ_API_KEY",
        os.getenv("GEMINI_API_KEY", "")
    ).strip()

    GROQ_MODEL: str = os.getenv(
        "GROQ_MODEL",
        os.getenv("GEMINI_MODEL", "qwen/qwen3.8-27b")
    ).strip()

    GROQ_TIMEOUT_SECONDS: float = float(
        os.getenv(
            "GROQ_TIMEOUT_SECONDS",
            os.getenv("GEMINI_TIMEOUT_SECONDS", "120.0")
        )
    )

    GROQ_MAX_RETRIES: int = int(
        os.getenv(
            "GROQ_MAX_RETRIES",
            os.getenv("GEMINI_MAX_RETRIES", "2")
        )
    )

    GROQ_RETRY_INITIAL_DELAY: float = float(
        os.getenv(
            "GROQ_RETRY_INITIAL_DELAY",
            os.getenv("GEMINI_RETRY_INITIAL_DELAY", "1.0")
        )
    )

    GROQ_RETRY_EXP_BASE: float = float(
        os.getenv(
            "GROQ_RETRY_EXP_BASE",
            os.getenv("GEMINI_RETRY_EXP_BASE", "2.0")
        )
    )

    # Backward compatibility aliases
    GEMINI_API_KEY: str = GROQ_API_KEY
    GEMINI_MODEL: str = GROQ_MODEL
    GEMINI_TIMEOUT_SECONDS: float = GROQ_TIMEOUT_SECONDS
    GEMINI_MAX_RETRIES: int = GROQ_MAX_RETRIES
    GEMINI_RETRY_INITIAL_DELAY: float = GROQ_RETRY_INITIAL_DELAY
    GEMINI_RETRY_EXP_BASE: float = GROQ_RETRY_EXP_BASE

    # Security & CORS
    FRONTEND_URL: str = os.getenv(
        "FRONTEND_URL",
        "http://localhost:5174"
    ).rstrip("/")

    ALLOWED_ORIGINS: List[str] = [
        FRONTEND_URL,
        "http://localhost:5174",
        "http://127.0.0.1:5174",
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "http://localhost:3000",
        "http://127.0.0.1:3000",
    ]

    # Rate Limiting & Request Limits
    RATE_LIMIT_PER_MINUTE: int = int(
        os.getenv("RATE_LIMIT_PER_MINUTE", "60")
    )

    MAX_REQUEST_SIZE_BYTES: int = int(
        os.getenv(
            "MAX_REQUEST_SIZE_BYTES",
            str(1 * 1024 * 1024)
        )
    )

    MAX_MESSAGE_LENGTH: int = int(
        os.getenv("MAX_MESSAGE_LENGTH", "4000")
    )

    MAX_CONVERSATION_HISTORY_TURNS: int = int(
        os.getenv("MAX_CONVERSATION_HISTORY_TURNS", "20")
    )

    # Firebase Authentication
    FIREBASE_PROJECT_ID: str = os.getenv(
        "FIREBASE_PROJECT_ID",
        "biotrack-e4344"
    ).strip()

    FIREBASE_CREDENTIALS_PATH: str = os.getenv(
        "FIREBASE_CREDENTIALS_PATH",
        "secrets/firebase-service-account.json"
    ).strip()

    # Google Meet Video Consultations (OAuth 2.0 Web Client)
    GOOGLE_CLIENT_ID: str = os.getenv("GOOGLE_CLIENT_ID", "").strip()
    GOOGLE_CLIENT_SECRET: str = os.getenv("GOOGLE_CLIENT_SECRET", "").strip()
    GOOGLE_MEET_REDIRECT_URI: str = os.getenv(
        "GOOGLE_MEET_REDIRECT_URI",
        "http://localhost:8000/api/consultations/google/callback"
    ).strip()
    GOOGLE_OAUTH_TOKEN_ENCRYPTION_KEY: str = os.getenv(
        "GOOGLE_OAUTH_TOKEN_ENCRYPTION_KEY", ""
    ).strip()

    # Optional family invitation email delivery (Resend)
    RESEND_API_KEY: str = os.getenv("RESEND_API_KEY", "").strip()
    FAMILY_INVITE_FROM: str = os.getenv("FAMILY_INVITE_FROM", "").strip()

    # AWS Configuration
    AWS_REGION: str = os.getenv("AWS_REGION", os.getenv("AWS_DEFAULT_REGION", "us-east-1")).strip()
    DYNAMODB_TABLE_NAME: str = os.getenv("DYNAMODB_TABLE_NAME", "BioTrajectoryHealthReadings").strip()
    DYNAMODB_ENDPOINT_URL: Optional[str] = os.getenv("DYNAMODB_ENDPOINT_URL", None)

    # Optional Amazon Bedrock AI configuration
    AI_PROVIDER: str = os.getenv("AI_PROVIDER", "groq").strip().lower()
    BEDROCK_MODEL_ID: str = os.getenv("BEDROCK_MODEL_ID", "anthropic.claude-3-haiku-20240307-v1:0").strip()

    # Optional Amazon Cognito User Pool configuration
    COGNITO_USER_POOL_ID: str = os.getenv("COGNITO_USER_POOL_ID", "").strip()
    COGNITO_APP_CLIENT_ID: str = os.getenv("COGNITO_APP_CLIENT_ID", "").strip()

    # Google Cloud Translation Configuration
    GOOGLE_TRANSLATE_API_KEY: str = os.getenv(
        "GOOGLE_TRANSLATE_API_KEY",
        os.getenv("GOOGLE_CLOUD_API_KEY", "")
    ).strip()
    GOOGLE_APPLICATION_CREDENTIALS: str = os.getenv(
        "GOOGLE_APPLICATION_CREDENTIALS", ""
    ).strip()
    TRANSLATION_TIMEOUT_SECONDS: float = float(
        os.getenv("TRANSLATION_TIMEOUT_SECONDS", "10.0")
    )
    TRANSLATION_CACHE_TTL_SECONDS: int = int(
        os.getenv("TRANSLATION_CACHE_TTL_SECONDS", "600")
    )
    TRANSLATION_MAX_BATCH_SIZE: int = int(
        os.getenv("TRANSLATION_MAX_BATCH_SIZE", "128")
    )

    # Google Maps Platform Places & Geocoding Configuration (Server-Side Only)
    GOOGLE_MAPS_API_KEY: str = os.getenv(
        "GOOGLE_MAPS_API_KEY",
        os.getenv(
            "GOOGLE_PLACES_API_KEY",
            os.getenv("GOOGLE_CLOUD_API_KEY", "")
        )
    ).strip()
    PLACES_SEARCH_TIMEOUT_SECONDS: float = float(
        os.getenv("PLACES_SEARCH_TIMEOUT_SECONDS", "12.0")
    )

    # MedlinePlus Consumer Health Topics
    MEDLINEPLUS_TIMEOUT_SECONDS: float = float(
        os.getenv("MEDLINEPLUS_TIMEOUT_SECONDS", "8.0")
    )

    # Infermedica Clinical Triage (Server-Side Only)
    INFERMEDICA_APP_ID: str = os.getenv("INFERMEDICA_APP_ID", "").strip()
    INFERMEDICA_APP_KEY: str = os.getenv("INFERMEDICA_APP_KEY", "").strip()
    INFERMEDICA_API_URL: str = os.getenv("INFERMEDICA_API_URL", "https://api.infermedica.com/v3").rstrip("/")
    INFERMEDICA_MODEL: str = os.getenv("INFERMEDICA_MODEL", "infermedica-en").strip()
    INFERMEDICA_TIMEOUT_SECONDS: float = float(
        os.getenv("INFERMEDICA_TIMEOUT_SECONDS", "10.0")
    )

    @property
    def firebase_credentials_file(self) -> Optional[Path]:
        """Resolve Firebase credentials path relative to backend directory."""

        if not self.FIREBASE_CREDENTIALS_PATH:
            return None

        credentials_path = Path(
            self.FIREBASE_CREDENTIALS_PATH
        )

        if not credentials_path.is_absolute():
            credentials_path = (
                BASE_DIR / credentials_path
            ).resolve()

        return credentials_path

    @property
    def is_groq_configured(self) -> bool:
        """Check whether a non-placeholder Groq API key is configured."""

        return bool(
            self.GROQ_API_KEY
            and self.GROQ_API_KEY not in {
                "YOUR_API_KEY",
                "YOUR_GROQ_API_KEY",
                ""
            }
        )

    @property
    def is_bedrock_configured(self) -> bool:
        """Check whether Amazon Bedrock is configured as AI provider."""
        return self.AI_PROVIDER == "bedrock" and bool(self.AWS_REGION)

    @property
    def is_gemini_configured(self) -> bool:
        """Backward-compatible alias for Groq configuration."""

        return self.is_groq_configured

    @property
    def is_google_meet_configured(self) -> bool:
        """Check whether Google Meet OAuth credentials are configured."""
        return bool(
            self.GOOGLE_CLIENT_ID
            and self.GOOGLE_CLIENT_SECRET
            and self.GOOGLE_CLIENT_ID.strip().lower() not in {
                "your_google_client_id_here",
                "your_client_id",
                "placeholder",
                "",
            }
        )

    @property
    def is_infermedica_configured(self) -> bool:
        """Check whether Infermedica API credentials are configured."""
        return bool(
            self.INFERMEDICA_APP_ID
            and self.INFERMEDICA_APP_KEY
            and self.INFERMEDICA_APP_ID.strip().lower() not in {
                "your_infermedica_app_id_here",
                "your_app_id",
                "placeholder",
                "",
            }
            and self.INFERMEDICA_APP_KEY.strip().lower() not in {
                "your_infermedica_app_key_here",
                "your_app_key",
                "placeholder",
                "",
            }
        )

    @property
    def is_google_maps_configured(self) -> bool:
        """Check whether Google Maps Platform Places & Geocoding API key is configured."""
        return bool(
            self.GOOGLE_MAPS_API_KEY
            and self.GOOGLE_MAPS_API_KEY.strip().lower() not in {
                "your_google_maps_api_key_here",
                "your_api_key",
                "your_places_api_key_here",
                "placeholder",
                "",
            }
        )

    @property
    def is_production_firebase_configured(self) -> bool:
        """Check whether Firebase Admin credentials are available."""

        if os.getenv("FIREBASE_CREDENTIALS_JSON") or os.getenv("FIREBASE_SERVICE_ACCOUNT_JSON"):
            return bool(self.FIREBASE_PROJECT_ID)

        credentials_file = self.firebase_credentials_file

        return bool(
            self.FIREBASE_PROJECT_ID
            and (
                (credentials_file and credentials_file.exists())
                or Path("/etc/secrets/firebase-service-account.json").exists()
                or Path("secrets/firebase-service-account.json").exists()
                or Path("backend/secrets/firebase-service-account.json").exists()
            )
        )


settings = Settings()
