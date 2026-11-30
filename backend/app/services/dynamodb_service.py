"""
BioTrajectory DynamoDB Reading Service
Handles persistence and retrieval of patient health readings in Amazon DynamoDB.
Includes in-memory fallback for local development when AWS credentials are not configured.
"""

import os
import uuid
import logging
from datetime import datetime, timezone
from decimal import Decimal
from typing import Dict, Any, List, Optional

import boto3
from botocore.exceptions import ClientError, NoCredentialsError

from app.core.config import settings

logger = logging.getLogger("biotrajectory.dynamodb")


def _to_decimal(obj: Any) -> Any:
    """Convert float values to Decimal for DynamoDB serialization."""
    if isinstance(obj, float):
        return Decimal(str(obj))
    if isinstance(obj, dict):
        return {k: _to_decimal(v) for k, v in obj.items()}
    if isinstance(obj, list):
        return [_to_decimal(v) for v in obj]
    return obj


def _from_decimal(obj: Any) -> Any:
    """Convert Decimal values back to int/float for JSON responses."""
    if isinstance(obj, Decimal):
        if obj % 1 == 0:
            return int(obj)
        return float(obj)
    if isinstance(obj, dict):
        return {k: _from_decimal(v) for k, v in obj.items()}
    if isinstance(obj, list):
        return [_from_decimal(v) for v in obj]
    return obj


class DynamoDBReadingService:
    """
    Service for storing and retrieving patient health readings in Amazon DynamoDB.
    Partition Key: userId (String)
    Sort Key: readingKey (String: {measuredAt}#{readingId})
    """

    _memory_store: Dict[str, List[Dict[str, Any]]] = {}
    _dynamodb_resource = None
    _dynamodb_client = None
    _is_live_dynamo_available: Optional[bool] = None

    @classmethod
    def get_resource(cls):
        """Get or initialize the boto3 DynamoDB resource."""
        if cls._dynamodb_resource is None:
            kwargs = {
                "region_name": settings.AWS_REGION,
            }
            if settings.DYNAMODB_ENDPOINT_URL:
                kwargs["endpoint_url"] = settings.DYNAMODB_ENDPOINT_URL
            
            try:
                cls._dynamodb_resource = boto3.resource("dynamodb", **kwargs)
                cls._dynamodb_client = boto3.client("dynamodb", **kwargs)
            except Exception as e:
                logger.warning(f"Failed to create boto3 DynamoDB client: {e}")
                return None
        return cls._dynamodb_resource

    @classmethod
    def get_client(cls):
        """Get or initialize the boto3 DynamoDB client."""
        cls.get_resource()
        return cls._dynamodb_client

    @classmethod
    def is_live_available(cls) -> bool:
        """Check if live DynamoDB is reachable."""
        if cls._is_live_dynamo_available is not None:
            return cls._is_live_dynamo_available

        try:
            client = cls.get_client()
            if not client:
                cls._is_live_dynamo_available = False
                return False

            client.describe_table(TableName=settings.DYNAMODB_TABLE_NAME)
            cls._is_live_dynamo_available = True
            logger.info(f"Verified connection to live DynamoDB table '{settings.DYNAMODB_TABLE_NAME}'")
            return True
        except (NoCredentialsError, ClientError) as e:
            logger.info(
                f"DynamoDB table '{settings.DYNAMODB_TABLE_NAME}' not accessible ({e}). "
                "Operating in in-memory simulation mode."
            )
            cls._is_live_dynamo_available = False
            return False
        except Exception as e:
            logger.warning(f"DynamoDB check error: {e}")
            cls._is_live_dynamo_available = False
            return False

    @classmethod
    def ensure_table_exists(cls) -> bool:
        """Create the DynamoDB table with on-demand billing if it does not exist."""
        try:
            client = cls.get_client()
            if not client:
                return False

            table_name = settings.DYNAMODB_TABLE_NAME
            existing_tables = client.list_tables().get("TableNames", [])
            if table_name in existing_tables:
                cls._is_live_dynamo_available = True
                return True

            logger.info(f"Creating DynamoDB table '{table_name}' with on-demand (PAY_PER_REQUEST) billing...")
            client.create_table(
                TableName=table_name,
                KeySchema=[
                    {"AttributeName": "userId", "KeyType": "HASH"},       # Partition Key
                    {"AttributeName": "readingKey", "KeyType": "RANGE"}    # Sort Key
                ],
                AttributeDefinitions=[
                    {"AttributeName": "userId", "AttributeType": "S"},
                    {"AttributeName": "readingKey", "AttributeType": "S"}
                ],
                BillingMode="PAY_PER_REQUEST",
                SSESpecification={"Enabled": True}
            )
            # Wait for table creation
            waiter = client.get_waiter("table_exists")
            waiter.wait(TableName=table_name)
            cls._is_live_dynamo_available = True
            logger.info(f"DynamoDB table '{table_name}' created successfully.")
            return True
        except Exception as e:
            logger.warning(f"Could not auto-create DynamoDB table: {e}")
            return False

    @classmethod
    def save_reading(cls, user_id: str, reading_data: Dict[str, Any]) -> Dict[str, Any]:
        """
        Store a validated health reading for the authorized user.
        Guarantees that userId is strictly set to the authenticated user.
        """
        if not user_id:
            raise ValueError("Authenticated userId is required to save reading.")

        reading_id = reading_data.get("id") or f"read_{uuid.uuid4().hex[:12]}"
        measured_at = reading_data.get("measuredAt") or datetime.now(timezone.utc).isoformat()
        created_at = datetime.now(timezone.utc).isoformat()
        
        # Format sort key: {measuredAt}#{readingId}
        reading_key = f"{measured_at}#{reading_id}"

        item = {
            "userId": user_id,
            "readingKey": reading_key,
            "id": reading_id,
            "type": reading_data.get("type", "blood_pressure"),
            "values": reading_data.get("values", {}),
            "measuredAt": measured_at,
            "source": reading_data.get("source", "manual"),
            "notes": reading_data.get("notes", ""),
            "createdAt": created_at,
            "storage": "aws_dynamodb"
        }

        if cls.is_live_available():
            try:
                resource = cls.get_resource()
                table = resource.Table(settings.DYNAMODB_TABLE_NAME)
                decimal_item = _to_decimal(item)
                table.put_item(Item=decimal_item)
                logger.info(f"Saved reading {reading_id} to DynamoDB table '{settings.DYNAMODB_TABLE_NAME}' for user {user_id}")
                return item
            except Exception as e:
                logger.error(f"Error saving to DynamoDB: {e}. Falling back to memory store.", exc_info=True)

        # In-memory store fallback
        if user_id not in cls._memory_store:
            cls._memory_store[user_id] = []
        cls._memory_store[user_id].insert(0, item)
        logger.info(f"Saved reading {reading_id} to in-memory store for user {user_id}")
        return item

    @classmethod
    def get_readings(cls, user_id: str, limit: int = 100) -> List[Dict[str, Any]]:
        """
        Retrieve readings for the authenticated user only.
        Partition key query ensures data isolation.
        """
        if not user_id:
            raise ValueError("Authenticated userId is required.")

        limit = max(1, min(limit, 500))

        if cls.is_live_available():
            try:
                resource = cls.get_resource()
                table = resource.Table(settings.DYNAMODB_TABLE_NAME)
                response = table.query(
                    KeyConditionExpression="userId = :uid",
                    ExpressionAttributeValues={":uid": user_id},
                    ScanIndexForward=False, # Descending order by measuredAt
                    Limit=limit
                )
                items = response.get("Items", [])
                converted = [_from_decimal(item) for item in items]
                logger.info(f"Retrieved {len(converted)} readings from DynamoDB for user {user_id}")
                return converted
            except Exception as e:
                logger.error(f"Error querying DynamoDB: {e}. Falling back to memory store.")

        # In-memory store fallback
        user_items = cls._memory_store.get(user_id, [])
        return user_items[:limit]

    @classmethod
    def get_personal_trend(cls, user_id: str) -> Dict[str, Any]:
        """
        Compute personal trajectory trends from the user's stored DynamoDB readings.
        """
        readings = cls.get_readings(user_id, limit=60)
        
        if not readings:
            return {
                "user_id": user_id,
                "readings_count": 0,
                "storage_backend": "aws_dynamodb" if cls.is_live_available() else "aws_dynamodb_simulation",
                "trajectory_status": "insufficient_data",
                "averages": {
                    "systolic": 120,
                    "diastolic": 80,
                    "pulse": 72,
                    "spo2": 99,
                    "steps": 7500
                },
                "trend_direction": {
                    "blood_pressure": "stable",
                    "oxygen": "optimal",
                    "activity": "steady"
                },
                "recent_trajectory": []
            }

        # Calculate averages from readings
        systolics = [r["values"]["systolic"] for r in readings if "values" in r and "systolic" in r["values"]]
        diastolics = [r["values"]["diastolic"] for r in readings if "values" in r and "diastolic" in r["values"]]
        pulses = [r["values"]["pulse"] for r in readings if "values" in r and "pulse" in r["values"]]
        spo2s = [r["values"]["spo2"] for r in readings if "values" in r and "spo2" in r["values"]]
        steps = [r["values"]["steps"] for r in readings if "values" in r and "steps" in r["values"]]

        avg_systolic = round(sum(systolics) / len(systolics), 1) if systolics else 120
        avg_diastolic = round(sum(diastolics) / len(diastolics), 1) if diastolics else 80
        avg_pulse = round(sum(pulses) / len(pulses), 1) if pulses else 72
        avg_spo2 = round(sum(spo2s) / len(spo2s), 1) if spo2s else 98.5
        avg_steps = round(sum(steps) / len(steps)) if steps else 8000

        # Determine trend direction
        bp_direction = "stable"
        if len(systolics) >= 2:
            diff = systolics[0] - systolics[-1] # most recent vs oldest in window
            if diff > 5:
                bp_direction = "elevated_trend"
            elif diff < -5:
                bp_direction = "improving_trend"

        activity_direction = "steady"
        if len(steps) >= 2:
            step_diff = steps[0] - steps[-1]
            if step_diff > 1000:
                activity_direction = "increasing"
            elif step_diff < -1000:
                activity_direction = "decreasing"

        # 7-point chronological trajectory for chart
        recent_7 = readings[:7]
        recent_7.reverse() # Chronological (left to right)
        chart_points = []
        for r in recent_7:
            vals = r.get("values", {})
            chart_points.append({
                "id": r.get("id"),
                "date": r.get("measuredAt"),
                "systolic": vals.get("systolic", avg_systolic),
                "diastolic": vals.get("diastolic", avg_diastolic),
                "pulse": vals.get("pulse", avg_pulse),
                "spo2": vals.get("spo2", avg_spo2),
                "steps": vals.get("steps", avg_steps)
            })

        return {
            "user_id": user_id,
            "readings_count": len(readings),
            "storage_backend": "aws_dynamodb" if cls.is_live_available() else "aws_dynamodb_simulation",
            "trajectory_status": "active_monitoring",
            "averages": {
                "systolic": avg_systolic,
                "diastolic": avg_diastolic,
                "pulse": avg_pulse,
                "spo2": avg_spo2,
                "steps": avg_steps
            },
            "trend_direction": {
                "blood_pressure": bp_direction,
                "oxygen": "optimal" if avg_spo2 >= 95 else "attention_needed",
                "activity": activity_direction
            },
            "recent_trajectory": chart_points
        }
