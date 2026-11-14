from fastapi import APIRouter

from src.api.routes import events, families, integrations, prescriptions, replies, scams

api_router = APIRouter()
for module in (families, events, replies, prescriptions, scams, integrations):
    api_router.include_router(module.router)
