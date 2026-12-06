"""
Cadena SHA-256 de la bitácora de auditoría.

El hash de un evento es SHA-256(hash anterior + salto de línea + JSON canónico).
El primer evento usa 64 ceros como hash anterior (GENESIS).
El JSON siempre sale con las mismas llaves en el mismo orden, y el payload
con sus llaves ordenadas, para que una relectura de SQLite no cambie el hash.
"""

import hashlib
import json
from typing import Any

GENESIS = "0" * 64


def ordenar(valor: Any) -> Any:
    """Ordena recursivamente las llaves de un diccionario para hash canónico."""
    if isinstance(valor, list):
        return [ordenar(v) for v in valor]
    if isinstance(valor, dict):
        return {k: ordenar(valor[k]) for k in sorted(valor.keys())}
    return valor


def hashear_evento(hash_previo: str, cuerpo: dict) -> str:
    """Calcula SHA-256 de hash_previo + JSON canónico del cuerpo."""
    canonico = json.dumps(
        {
            "actor": cuerpo["actor"],
            "entregaId": cuerpo.get("entregaId"),
            "estadoAnterior": cuerpo.get("estadoAnterior"),
            "estadoNuevo": cuerpo.get("estadoNuevo"),
            "ocurridoEn": cuerpo["ocurridoEn"],
            "operacionId": cuerpo["operacionId"],
            "origen": cuerpo["origen"],
            "payload": ordenar(cuerpo["payload"]),
            "tipoEvento": cuerpo["tipoEvento"],
            "transaccionId": cuerpo.get("transaccionId"),
        },
        sort_keys=True,
        separators=(",", ":"),
    )
    return hashlib.sha256(f"{hash_previo}\n{canonico}".encode("utf-8")).hexdigest()
