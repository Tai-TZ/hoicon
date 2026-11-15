from fastapi import APIRouter

from src.api.routes import care, events, families, family_info, notes, prescriptions, replies, scams, telegram, voice

api_router = APIRouter()
for module in (families, family_info, events, care, notes, replies, prescriptions, scams, voice, telegram):
    api_router.include_router(module.router)
