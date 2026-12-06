"""Modelos de datos con SQLModel (SQLite)."""

from datetime import datetime, timezone
from typing import Optional
from sqlmodel import SQLModel, Field, Relationship


class Escuela(SQLModel, table=True):
    __tablename__ = "escuelas"

    id: Optional[str] = Field(default=None, primary_key=True)
    nombre: str
    pey_api_key: str
    pey_webhook_secret: str
    pey_bank_account_id: Optional[str] = None
    activa: bool = True
    created_at: Optional[datetime] = Field(default_factory=lambda: datetime.now(timezone.utc))
    updated_at: Optional[datetime] = Field(default_factory=lambda: datetime.now(timezone.utc))

    grupos: list["Grupo"] = Relationship(back_populates="escuela")
    alumnos: list["Alumno"] = Relationship(back_populates="escuela")
    obligaciones: list["Obligacion"] = Relationship(back_populates="escuela")
    cobros: list["CobroCodi"] = Relationship(back_populates="escuela")


class Grupo(SQLModel, table=True):
    __tablename__ = "grupos"

    id: Optional[str] = Field(default=None, primary_key=True)
    escuela_id: str = Field(foreign_key="escuelas.id")
    nombre: str
    ciclo: str
    created_at: Optional[datetime] = Field(default_factory=lambda: datetime.now(timezone.utc))
    updated_at: Optional[datetime] = Field(default_factory=lambda: datetime.now(timezone.utc))

    escuela: Optional[Escuela] = Relationship(back_populates="grupos")
    alumnos: list["Alumno"] = Relationship(back_populates="grupo")


class Alumno(SQLModel, table=True):
    __tablename__ = "alumnos"

    id: Optional[str] = Field(default=None, primary_key=True)
    escuela_id: str = Field(foreign_key="escuelas.id")
    grupo_id: str = Field(foreign_key="grupos.id")
    nombre: str
    apellido: str
    telefono_tutor: Optional[str] = None
    created_at: Optional[datetime] = Field(default_factory=lambda: datetime.now(timezone.utc))
    updated_at: Optional[datetime] = Field(default_factory=lambda: datetime.now(timezone.utc))

    escuela: Optional[Escuela] = Relationship(back_populates="alumnos")
    grupo: Optional[Grupo] = Relationship(back_populates="alumnos")
    obligaciones: list["Obligacion"] = Relationship(back_populates="alumno")


class Obligacion(SQLModel, table=True):
    __tablename__ = "obligaciones"

    id: Optional[str] = Field(default=None, primary_key=True)
    alumno_id: str = Field(foreign_key="alumnos.id")
    escuela_id: str = Field(foreign_key="escuelas.id")
    concepto: str
    periodo: str
    monto_centavos: int
    estado: str = "pendiente"  # pendiente, cobro_emitido, pagada, cancelada
    fecha_limite: Optional[str] = None
    created_at: Optional[datetime] = Field(default_factory=lambda: datetime.now(timezone.utc))
    updated_at: Optional[datetime] = Field(default_factory=lambda: datetime.now(timezone.utc))

    escuela: Optional[Escuela] = Relationship(back_populates="obligaciones")
    alumno: Optional[Alumno] = Relationship(back_populates="obligaciones")
    cobros: list["CobroCodi"] = Relationship(back_populates="obligacion")


class CobroCodi(SQLModel, table=True):
    __tablename__ = "cobros_codi"

    id: Optional[str] = Field(default=None, primary_key=True)
    obligacion_id: str = Field(foreign_key="obligaciones.id")
    escuela_id: str = Field(foreign_key="escuelas.id")
    pey_qr_id: str
    qr_string: str
    qr_imagen: Optional[str] = None
    num_ref: str
    monto_centavos: int
    concepto: str
    expiracion_segundos: int
    estado: str = "emitido"  # emitido, pagado
    pey_transaction_id: Optional[str] = None
    pagado_en: Optional[datetime] = None
    idempotencia: Optional[str] = None
    created_at: Optional[datetime] = Field(default_factory=lambda: datetime.now(timezone.utc))

    escuela: Optional[Escuela] = Relationship(back_populates="cobros")
    obligacion: Optional[Obligacion] = Relationship(back_populates="cobros")


class AuditLedger(SQLModel, table=True):
    __tablename__ = "audit_ledger"

    id: Optional[int] = Field(default=None, primary_key=True)
    operacion_id: str
    ocurrido_en: str
    tipo_evento: str
    estado_anterior: Optional[str] = None
    estado_nuevo: Optional[str] = None
    origen: str  # api, webhook, sistema
    transaccion_id: Optional[str] = None
    actor: str
    payload: str  # JSON string
    entrega_id: Optional[str] = None
    hash_previo: str
    hash: str


# Schemas de respuesta (no son tablas, solo para serializar)

class EscuelaPublica(SQLModel):
    id: str
    nombre: str
    pey_bank_account_id: Optional[str] = None
    activa: bool
    credenciales_configuradas: bool
    created_at: Optional[datetime] = None
    updated_at: Optional[datetime] = None


class GrupoPublico(SQLModel):
    id: str
    escuela_id: str
    nombre: str
    ciclo: str
    created_at: Optional[datetime] = None
    updated_at: Optional[datetime] = None


class AlumnoPublico(SQLModel):
    id: str
    escuela_id: str
    grupo_id: str
    nombre: str
    apellido: str
    telefono_tutor: Optional[str] = None
    created_at: Optional[datetime] = None
    updated_at: Optional[datetime] = None


class ObligacionPublica(SQLModel):
    id: str
    alumno_id: str
    escuela_id: str
    concepto: str
    periodo: str
    monto_centavos: int
    estado: str
    fecha_limite: Optional[str] = None
    created_at: Optional[datetime] = None
    updated_at: Optional[datetime] = None


class CobroPublico(SQLModel):
    id: str
    obligacion_id: str
    escuela_id: str
    pey_qr_id: str
    qr_string: str
    qr_imagen: Optional[str] = None
    num_ref: str
    monto_centavos: int
    concepto: str
    expiracion_segundos: int
    estado: str
    pey_transaction_id: Optional[str] = None
    pagado_en: Optional[str] = None
    created_at: Optional[str] = None


class EventoBitacora(SQLModel):
    id: int
    operacion_id: str
    ocurrido_en: str
    tipo_evento: str
    estado_anterior: Optional[str] = None
    estado_nuevo: Optional[str] = None
    origen: str
    transaccion_id: Optional[str] = None
    actor: str
    payload: dict
    entrega_id: Optional[str] = None
    hash_previo: str
    hash: str


class Pagina(SQLModel, generic=True):
    datos: list
    pagina: int
    limite: int
    hay_mas: bool
