"""
BioTrajectory Nearby Care API Router
Provides endpoints to search for nearby verified clinics, doctors, and pharmacies,
geocoding search queries, and retrieving provider details via Google Maps Platform.
"""

import logging
from typing import Any, Dict, List, Optional

from fastapi import APIRouter, HTTPException, Query, status
from pydantic import BaseModel, Field

from app.services.places_service import places_service

logger = logging.getLogger("biotrajectory.places_api")

router = APIRouter(prefix="/api/nearby-care", tags=["Nearby Care Finder"])


class PlaceItem(BaseModel):
    id: str
    place_id: str
    name: str
    category: str
    category_label: str
    address: str
    lat: float
    lng: float
    distance_km: float
    distance_miles: float
    phone: Optional[str] = None
    rating: Optional[float] = None
    user_ratings_total: Optional[int] = None
    is_open_now: Optional[bool] = None
    opening_hours: Optional[List[str]] = None
    fees_info: str = "Contact for fees"
    source: str = "Google Places"
    directions_url: str
    maps_url: str
    types: List[str] = []


class SearchCenter(BaseModel):
    lat: float
    lng: float
    formatted_address: Optional[str] = None


class NearbyCareSearchResponse(BaseModel):
    success: bool
    configured: bool
    results: List[PlaceItem] = []
    total: int = 0
    center: Optional[SearchCenter] = None
    category: str = "all"
    radius_meters: int = 5000
    message: Optional[str] = None
    disclaimer: Optional[str] = (
        "Listings, hours, and contact details are retrieved via Google Places. "
        "Always verify services, fees, and appointment availability directly with the provider. "
        "BioTrajectory does not provide medical recommendations or endorse specific facilities. "
        "For life-threatening emergencies, immediately dial 911 or your local emergency number."
    )


class CategoryMeta(BaseModel):
    id: str
    label: str


class NearbyCareConfigResponse(BaseModel):
    configured: bool
    provider: str = "Google Maps Platform"
    supported_categories: List[CategoryMeta]
    default_radius_meters: int = 5000
    allowed_radii_meters: List[int] = [1000, 2000, 5000, 10000, 25000, 50000]


@router.get("/config", response_model=NearbyCareConfigResponse)
async def get_nearby_care_config():
    """Return public status and allowed filters for Nearby Care finder."""
    return NearbyCareConfigResponse(
        configured=places_service.is_configured,
        provider="Google Maps Platform",
        supported_categories=[
            CategoryMeta(id="all", label="All Providers"),
            CategoryMeta(id="clinic", label="Clinics & Urgent Care"),
            CategoryMeta(id="doctor", label="Doctors & Physicians"),
            CategoryMeta(id="pharmacy", label="Pharmacies & Drugstores"),
        ],
        default_radius_meters=5000,
        allowed_radii_meters=[1000, 2000, 5000, 10000, 25000, 50000],
    )


@router.get("/search", response_model=NearbyCareSearchResponse)
async def search_nearby_care(
    lat: Optional[float] = Query(None, ge=-90.0, le=90.0, description="Latitude for proximity center"),
    lng: Optional[float] = Query(None, ge=-180.0, le=180.0, description="Longitude for proximity center"),
    query: Optional[str] = Query(None, max_length=200, description="City, address, or postal code to geocode"),
    category: str = Query("all", pattern="^(all|clinic|doctor|pharmacy)$", description="Provider category"),
    radius: int = Query(5000, ge=500, le=50000, description="Search radius in meters (500m to 50km)"),
):
    """
    Search for nearby clinics, doctors, and pharmacies.
    Accepts coordinates or text query (address/city/postal code).
    """
    # 1. Check if backend is configured
    if not places_service.is_configured:
        return NearbyCareSearchResponse(
            success=False,
            configured=False,
            results=[],
            total=0,
            category=category,
            radius_meters=radius,
            message=(
                "Google Maps Platform Places API is not configured on the server. "
                "To enable live care search, set GOOGLE_MAPS_API_KEY in the backend environment."
            ),
        )

    resolved_lat = lat
    resolved_lng = lng
    formatted_address = None

    # 2. If text query provided without coordinates, geocode first
    if (resolved_lat is None or resolved_lng is None) and query and query.strip():
        geocode_result = await places_service.geocode_query(query.strip())
        if not geocode_result:
            return NearbyCareSearchResponse(
                success=False,
                configured=True,
                results=[],
                total=0,
                category=category,
                radius_meters=radius,
                message=f"Could not locate '{query.strip()}'. Please check the spelling or try a postal code, city, or address.",
            )
        resolved_lat = geocode_result["lat"]
        resolved_lng = geocode_result["lng"]
        formatted_address = geocode_result.get("formatted_address")

    # 3. If still no coordinates, guide user to search or share location
    if resolved_lat is None or resolved_lng is None:
        return NearbyCareSearchResponse(
            success=True,
            configured=True,
            results=[],
            total=0,
            category=category,
            radius_meters=radius,
            message="Enter a city, postal code, or address, or choose 'Use my location' to discover nearby care facilities.",
        )

    # 4. Perform Nearby Care search
    search_data = await places_service.search_nearby(
        lat=resolved_lat,
        lng=resolved_lng,
        radius=radius,
        category=category,
    )

    center_meta = SearchCenter(
        lat=resolved_lat,
        lng=resolved_lng,
        formatted_address=formatted_address,
    )

    return NearbyCareSearchResponse(
        success=search_data.get("success", True),
        configured=search_data.get("configured", True),
        results=search_data.get("results", []),
        total=search_data.get("total", 0),
        center=center_meta,
        category=category,
        radius_meters=radius,
        message=search_data.get("message"),
        disclaimer=search_data.get("disclaimer"),
    )


@router.get("/details/{place_id}")
async def get_nearby_care_details(place_id: str):
    """Retrieve verified phone number and opening hours for a specific place."""
    if not place_id or not place_id.strip():
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="A valid Google place_id parameter is required.",
        )

    details = await places_service.get_place_details(place_id.strip())
    if not details:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Provider details could not be retrieved from Google Places.",
        )

    return {"success": True, "data": details}
