from fastapi import APIRouter

from src.api.routes import (
    blood_pressure,
    care,
    events,
    families,
    family_info,
    notes,
    prescriptions,
    replies,
    scams,
    telegram,
    voice,
)

api_router = APIRouter()
MODULES = (
    families,
    family_info,
    events,
    care,
    blood_pressure,
    notes,
    replies,
    prescriptions,
    scams,
    voice,
    telegram,
)
for module in MODULES:
    api_router.include_router(module.router)
