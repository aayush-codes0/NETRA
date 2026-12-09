from abc import ABC, abstractmethod


class AIProvider(ABC):
    name = "base"

    @abstractmethod
    def complete(self, system: str, user: str) -> str:
        raise NotImplementedError
