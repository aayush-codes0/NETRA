from app.ai.provider import AIProvider


class FallbackProvider(AIProvider):
    name = "fallback"

    def complete(self, system: str, user: str) -> str:
        return (
            "Deterministic wording (no LLM). The answer below is assembled only from retrieved graph facts. "
            "If a path or evidence list is empty, the system did not find supporting records."
        )
