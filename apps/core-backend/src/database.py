"""Configuración de SQLite con SQLModel."""

from sqlmodel import SQLModel, create_engine, Session
import os

DATABASE_URL = os.getenv("DATABASE_URL", "sqlite:///./payflow.db")

# Para SQLite, check_same_thread=False permite usar la conexión en distintos hilos (FastAPI/uvicorn).
engine = create_engine(DATABASE_URL, echo=False, connect_args={"check_same_thread": False})


def create_db_and_tables():
    """Crea todas las tablas definidas en los modelos SQLModel."""
    SQLModel.metadata.create_all(engine)


def get_session():
    """Dependencia de FastAPI que provee una sesión de SQLModel."""
    with Session(engine) as session:
        yield session
