from __future__ import annotations

from abc import ABC, abstractmethod


class AIProvider(ABC):
    """Abstract base for AI providers (Groq, fallback, etc.)."""

    name: str = "base"

    @abstractmethod
    def complete(self, system: str, user: str) -> str:
        """Return a completion string given system and user prompt."""
        ...
