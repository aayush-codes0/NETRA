from app.ai.fallback import FallbackProvider
from app.ai.groq import GroqProvider
from app.ai.provider import AIProvider
from app.config import settings


def get_provider() -> AIProvider:
    if settings.groq_api_key:
        return GroqProvider()
    return FallbackProvider()
