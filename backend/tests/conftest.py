import os

os.environ.setdefault("NETRA_DATABASE_URL", "sqlite:///./test_netra.db")
os.environ.setdefault("NETRA_SECRET_KEY", "test-secret")
