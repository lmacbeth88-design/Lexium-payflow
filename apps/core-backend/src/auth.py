"""
Autenticación de la API interna.

Endpoints /api/v1 requieren Authorization: Bearer <INTERNAL_API_TOKEN>
y cabecera X-Actor para identificar quién autorizó la operación.
"""

import os
import hmac
import re
from typing import Optional
from fastapi import HTTPException, Header, Request


def _get_internal_token() -> str:
    return os.getenv("INTERNAL_API_TOKEN", "")


def verificar_token(request: Request) -> None:
    """Valida el token Bearer en la cabecera Authorization."""
    token = _get_internal_token()
    if not token:
        raise HTTPException(status_code=500, detail="configuracion: Falta INTERNAL_API_TOKEN")

    authorization = request.headers.get("authorization", "")
    esperado = f"Bearer {token}"
    if not hmac.compare_digest(authorization, esperado):
        raise HTTPException(status_code=401, detail="no_autorizado: El token interno no es válido.")


def obtener_actor(x_actor: str = Header(None)) -> str:
    """
    Extrae y valida la cabecera X-Actor.
    Queda grabado en audit_ledger.actor.
    """
    if not x_actor or not x_actor.strip():
        raise HTTPException(status_code=400, detail="actor_requerido: La cabecera X-Actor es obligatoria.")
    actor = x_actor.strip()
    if not re.match(r"^[\w.@:-]{2,80}$", actor):
        raise HTTPException(
            status_code=400,
            detail="actor_requerido: X-Actor debe tener entre 2 y 80 caracteres (letras, números, punto, guion, dos puntos).",
        )
    return actor


def obtener_idempotencia(idempotency_key: Optional[str] = Header(None)) -> Optional[str]:
    """
    Extrae y valida la cabecera Idempotency-Key.
    Devuelve None si no se envía.
    """
    if not idempotency_key or not idempotency_key.strip():
        return None
    valor = idempotency_key.strip()
    if not re.match(r"^[A-Za-z0-9._:-]{8,80}$", valor):
        raise HTTPException(
            status_code=400,
            detail="idempotencia_invalida: Usa entre 8 y 80 caracteres (letras, números, punto, guion, dos puntos).",
        )
    return valor
