"""
Cliente para crear QR CoDi en Pey.

POST https://api.pey.mx/codi/qr
Authorization: Bearer <api key de la escuela>

PayFlow no recibe el dinero. Pey liquida en la cuenta vinculada a esa API key,
o en pey_bank_account_id si la escuela registró una cuenta concreta.
"""

import json
import urllib.request
import urllib.error
from typing import Optional

PEY_API_BASE_URL = "https://api.pey.mx"


class PeyError(Exception):
    def __init__(self, status: int, codigo: str, mensaje: str):
        self.status = status
        self.codigo = codigo
        self.mensaje = mensaje
        super().__init__(mensaje)


class SolicitudQr:
    def __init__(
        self,
        amount: float,
        concept: str,
        expiration: int,
        num_ref: str,
        generate_image: bool = False,
        bank_account_id: Optional[str] = None,
        metadata: Optional[dict] = None,
    ):
        self.amount = amount
        self.concept = concept
        self.expiration = expiration
        self.num_ref = num_ref
        self.generate_image = generate_image
        self.bank_account_id = bank_account_id
        self.metadata = metadata or {}


class QrCreado:
    def __init__(self, id: str, qr_string: str, qr_imagen: Optional[str] = None):
        self.id = id
        self.qr_string = qr_string
        self.qr_imagen = qr_imagen


def crear_qr_codi(api_key: str, solicitud: SolicitudQr) -> QrCreado:
    """Emite un QR CoDi en la cuenta de la escuela a través de la API de Pey."""
    base = PEY_API_BASE_URL.rstrip("/")
    url = f"{base}/codi/qr"

    body = {
        "amount": solicitud.amount,
        "concept": solicitud.concept,
        "expiration": solicitud.expiration,
        "numRef": solicitud.num_ref,
        "generateImage": solicitud.generate_image,
        "metadata": solicitud.metadata,
    }
    if solicitud.bank_account_id:
        body["bankAccountId"] = solicitud.bank_account_id

    data = json.dumps(body).encode("utf-8")
    req = urllib.request.Request(
        url,
        data=data,
        headers={
            "Authorization": f"Bearer {api_key}",
            "Content-Type": "application/json",
            "Accept": "application/json",
        },
        method="POST",
    )

    try:
        with urllib.request.urlopen(req, timeout=20) as respuesta:
            if respuesta.status != 201:
                raise PeyError(respuesta.status, "pey_rechazo", f"Pey respondió {respuesta.status}")
            texto = respuesta.read().decode("utf-8")
            json_data = json.loads(texto) if texto else None
    except urllib.error.HTTPError as e:
        texto = e.read().decode("utf-8") if e.fp else ""
        mensaje = None
        try:
            err_json = json.loads(texto)
            mensaje = err_json.get("error", {}).get("message") if isinstance(err_json, dict) else None
        except Exception:
            pass
        raise PeyError(
            422 if e.code == 400 else 502,
            "pey_rechazo",
            mensaje or f"Pey respondió {e.code} al crear el QR.",
        )
    except urllib.error.URLError as e:
        raise PeyError(502, "pey_inalcanzable", "No se pudo contactar el API de Pey.")

    if not json_data or "id" not in json_data or "qrString" not in json_data:
        raise PeyError(502, "pey_respuesta_inesperada", "Pey respondió 201, pero el cuerpo no trae el QR.")

    return QrCreado(
        id=json_data["id"],
        qr_string=json_data["qrString"],
        qr_imagen=json_data.get("qrImage"),
    )
