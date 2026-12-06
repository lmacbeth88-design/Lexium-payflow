"""
Verificación de firma de webhooks de Pey con Standard Webhooks.

Pey firma cada webhook con Standard Webhooks (cabeceras webhook-id, webhook-timestamp, webhook-signature).
El secreto pertenece a la API key de la escuela (whsec_…).
https://docs.pey.mx/docs/webhooks/introduction
"""

from standardwebhooks import Webhook, WebhookVerificationError


class FirmaInvalida(Exception):
    def __init__(self, codigo: str, mensaje: str):
        self.codigo = codigo
        self.mensaje = mensaje
        super().__init__(mensaje)


def verificar_firma_pey(secreto: str, cuerpo: str, cabeceras: dict) -> str:
    """
    Verifica la firma de un webhook de Pey.
    Devuelve el webhook-id (entrega_id) para idempotencia.
    Lanza FirmaInvalida si la firma no es válida o faltan cabeceras.
    """
    webhook_id = cabeceras.get("webhook-id", "")
    webhook_timestamp = cabeceras.get("webhook-timestamp", "")
    webhook_signature = cabeceras.get("webhook-signature", "")

    if not webhook_id or not webhook_timestamp or not webhook_signature:
        raise FirmaInvalida("firma_ausente", "El webhook no trae las cabeceras de Standard Webhooks.")

    try:
        validador = Webhook(secreto)
        validador.verify(cuerpo, {
            "webhook-id": webhook_id,
            "webhook-timestamp": webhook_timestamp,
            "webhook-signature": webhook_signature,
        })
    except WebhookVerificationError:
        raise FirmaInvalida("firma_invalida", "La firma del webhook de Pey no es válida.")

    return webhook_id
