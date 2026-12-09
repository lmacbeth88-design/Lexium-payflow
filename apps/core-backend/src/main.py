"""
Lexium PayFlow - Máquina A (backend Python)
FastAPI + SQLModel + SQLite

Endpoints:
  GET/POST    /api/v1/escuelas
  GET/PATCH/DELETE /api/v1/escuelas/{id}
  GET/POST    /api/v1/grupos
  GET/PATCH/DELETE /api/v1/grupos/{id}
  GET/POST    /api/v1/alumnos
  GET/PATCH/DELETE /api/v1/alumnos/{id}
  GET/POST    /api/v1/obligaciones
  GET/PATCH/DELETE /api/v1/obligaciones/{id}
  GET/POST    /api/v1/cobros
  GET         /api/v1/cobros/{id}
  GET         /api/v1/bitacora
  GET         /api/v1/bitacora/verificar
  POST        /api/webhooks/pey/{escuela_id}
  GET         /api/salud
"""

# Carga variables de entorno desde .env si existe.
from dotenv import load_dotenv
load_dotenv()

import csv
import io
import json
import uuid
from datetime import datetime, timezone
from typing import Optional, List, Dict, Any

import openpyxl
from fastapi import FastAPI, Depends, HTTPException, Header, Request, File, UploadFile, Form
from fastapi.responses import JSONResponse
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field
from sqlmodel import Session, select, func

from .database import engine, create_db_and_tables, get_session
from .models import (
    Escuela, Grupo, Alumno, Obligacion, CobroCodi, AuditLedger,
    EscuelaPublica, GrupoPublico, AlumnoPublico, ObligacionPublica,
    CobroPublico, EventoBitacora,
)
from .cadena import GENESIS, hashear_evento
from .pesos import centavos_a_pesos, pesos_a_centavos
from .pey_client import crear_qr_codi, SolicitudQr, PeyError
from .pey_firma import verificar_firma_pey, FirmaInvalida
from .auth import verificar_token, obtener_actor, obtener_idempotencia

app = FastAPI(title="Lexium PayFlow · Máquina A", version="0.1.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# ---------------------------------------------------------------------------
# Inicialización
# ---------------------------------------------------------------------------

@app.on_event("startup")
def on_startup():
    create_db_and_tables()


# ---------------------------------------------------------------------------
# Pydantic request/response schemas
# ---------------------------------------------------------------------------

class EscuelaCreate(BaseModel):
    nombre: str
    pey_api_key: str
    pey_webhook_secret: str
    pey_bank_account_id: Optional[str] = None


class EscuelaUpdate(BaseModel):
    nombre: Optional[str] = None
    pey_api_key: Optional[str] = None
    pey_webhook_secret: Optional[str] = None
    pey_bank_account_id: Optional[str] = None
    activa: Optional[bool] = None


class GrupoCreate(BaseModel):
    escuela_id: str
    nombre: str
    ciclo: str


class GrupoUpdate(BaseModel):
    nombre: Optional[str] = None
    ciclo: Optional[str] = None


class AlumnoCreate(BaseModel):
    escuela_id: str
    grupo_id: str
    nombre: str
    apellido: str
    telefono_tutor: Optional[str] = None


class AlumnoUpdate(BaseModel):
    nombre: Optional[str] = None
    apellido: Optional[str] = None
    telefono_tutor: Optional[str] = None
    grupo_id: Optional[str] = None
    escuela_id: Optional[str] = None


class ObligacionCreate(BaseModel):
    alumno_id: str
    concepto: str
    periodo: str
    monto_centavos: int
    fecha_limite: Optional[str] = None


class ObligacionUpdate(BaseModel):
    concepto: Optional[str] = None
    monto_centavos: Optional[int] = None
    fecha_limite: Optional[str] = None
    estado: Optional[str] = None


class CobroCreate(BaseModel):
    obligacion_id: str
    expiracion_segundos: int = 86400
    generar_imagen: bool = False


class PaginaResponse(BaseModel):
    datos: List[Any]
    pagina: int
    limite: int
    hay_mas: bool


# ---------------------------------------------------------------------------
# Utilidades
# ---------------------------------------------------------------------------

def _ahora_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def _nuevo_uuid() -> str:
    return str(uuid.uuid4())


def _anexar_evento(
    session: Session,
    operacion_id: str,
    tipo_evento: str,
    estado_anterior: Optional[str],
    estado_nuevo: Optional[str],
    origen: str,
    actor: str,
    payload: dict,
    transaccion_id: Optional[str] = None,
    entrega_id: Optional[str] = None,
):
    """Añade un evento encadenado a audit_ledger dentro de la transacción activa.

    Nota: con SQLite no se usa pg_advisory_xact_lock (PostgreSQL).
    SQLite serializa automáticamente las escrituras dentro de una transacción,
    lo que proporciona el mismo efecto de exclusión mutua para la bitácora.
    """

    ultimo = session.exec(
        select(AuditLedger).order_by(AuditLedger.id.desc()).limit(1)
    ).first()

    hash_previo = ultimo.hash if ultimo else GENESIS
    cuerpo = {
        "actor": actor,
        "entregaId": entrega_id,
        "estadoAnterior": estado_anterior,
        "estadoNuevo": estado_nuevo,
        "ocurridoEn": _ahora_iso(),
        "operacionId": operacion_id,
        "origen": origen,
        "payload": payload,
        "tipoEvento": tipo_evento,
        "transaccionId": transaccion_id,
    }
    hash_actual = hashear_evento(hash_previo, cuerpo)

    evento = AuditLedger(
        operacion_id=operacion_id,
        ocurrido_en=cuerpo["ocurridoEn"],
        tipo_evento=tipo_evento,
        estado_anterior=estado_anterior,
        estado_nuevo=estado_nuevo,
        origen=origen,
        transaccion_id=transaccion_id,
        actor=actor,
        payload=json.dumps(payload, sort_keys=True, separators=(",", ":")),
        entrega_id=entrega_id,
        hash_previo=hash_previo,
        hash=hash_actual,
    )
    session.add(evento)
    session.flush()


def _publicar_escuela(e: Escuela) -> EscuelaPublica:
    credenciales_configuradas = bool(e.pey_api_key and e.pey_webhook_secret)
    return EscuelaPublica(
        id=e.id,
        nombre=e.nombre,
        pey_bank_account_id=e.pey_bank_account_id,
        activa=e.activa,
        credenciales_configuradas=credenciales_configuradas,
        created_at=e.created_at,
        updated_at=e.updated_at,
    )


def _publicar_grupo(g: Grupo) -> GrupoPublico:
    return GrupoPublico(
        id=g.id,
        escuela_id=g.escuela_id,
        nombre=g.nombre,
        ciclo=g.ciclo,
        created_at=g.created_at,
        updated_at=g.updated_at,
    )


def _publicar_alumno(a: Alumno) -> AlumnoPublico:
    return AlumnoPublico(
        id=a.id,
        escuela_id=a.escuela_id,
        grupo_id=a.grupo_id,
        nombre=a.nombre,
        apellido=a.apellido,
        telefono_tutor=a.telefono_tutor,
        created_at=a.created_at,
        updated_at=a.updated_at,
    )


def _publicar_obligacion(o: Obligacion) -> ObligacionPublica:
    return ObligacionPublica(
        id=o.id,
        alumno_id=o.alumno_id,
        escuela_id=o.escuela_id,
        concepto=o.concepto,
        periodo=o.periodo,
        monto_centavos=o.monto_centavos,
        estado=o.estado,
        fecha_limite=o.fecha_limite,
        created_at=o.created_at,
        updated_at=o.updated_at,
    )


def _publicar_cobro(c: CobroCodi) -> CobroPublico:
    return CobroPublico(
        id=c.id,
        obligacion_id=c.obligacion_id,
        escuela_id=c.escuela_id,
        pey_qr_id=c.pey_qr_id,
        qr_string=c.qr_string,
        qr_imagen=c.qr_imagen,
        num_ref=c.num_ref,
        monto_centavos=c.monto_centavos,
        concepto=c.concepto,
        expiracion_segundos=c.expiracion_segundos,
        estado=c.estado,
        pey_transaction_id=c.pey_transaction_id,
        pagado_en=c.pagado_en.isoformat() if c.pagado_en else None,
        created_at=c.created_at.isoformat() if c.created_at else None,
    )


# ---------------------------------------------------------------------------
# Salud
# ---------------------------------------------------------------------------

@app.get("/api/salud")
def salud(session: Session = Depends(get_session)):
    try:
        session.exec(select(Escuela).limit(1))
        return {"servicio": "lexium-payflow", "maquina": "A", "base": "ok"}
    except Exception:
        return JSONResponse(
            {"servicio": "lexium-payflow", "maquina": "A", "base": "no"},
            status_code=503,
        )


# ---------------------------------------------------------------------------
# Escuelas
# ---------------------------------------------------------------------------

@app.get("/api/v1/escuelas")
def listar_escuelas(
    pagina: int = 1,
    limite: int = 50,
    session: Session = Depends(get_session),
    request: Request = None,
):
    verificar_token(request)
    if pagina < 1 or limite < 1 or limite > 200:
        raise HTTPException(status_code=400, detail="paginacion_invalida")

    offset = (pagina - 1) * limite
    total = session.exec(select(func.count()).select_from(Escuela)).one()
    filas = session.exec(select(Escuela).offset(offset).limit(limite + 1)).all()
    hay_mas = len(filas) > limite

    return PaginaResponse(
        datos=[_publicar_escuela(e) for e in filas[:limite]],
        pagina=pagina,
        limite=limite,
        hay_mas=hay_mas,
    )


@app.post("/api/v1/escuelas", status_code=201)
def crear_escuela(
    entrada: EscuelaCreate,
    request: Request,
    session: Session = Depends(get_session),
):
    verificar_token(request)
    actor = obtener_actor(request.headers.get("x-actor"))

    e = Escuela(
        id=_nuevo_uuid(),
        nombre=entrada.nombre,
        pey_api_key=entrada.pey_api_key,
        pey_webhook_secret=entrada.pey_webhook_secret,
        pey_bank_account_id=entrada.pey_bank_account_id,
    )
    session.add(e)
    session.flush()
    session.refresh(e)

    _anexar_evento(
        session, e.id, "escuela_creada", None, "activa", "api", actor,
        {"nombre": e.nombre, "pey_bank_account_id": e.pey_bank_account_id},
    )
    session.commit()
    return _publicar_escuela(e)


@app.get("/api/v1/escuelas/{escuela_id}")
def obtener_escuela(escuela_id: str, session: Session = Depends(get_session), request: Request = None):
    verificar_token(request)
    e = session.get(Escuela, escuela_id)
    if not e:
        raise HTTPException(status_code=404, detail="no_encontrada: La escuela no existe.")
    return _publicar_escuela(e)


@app.patch("/api/v1/escuelas/{escuela_id}")
def actualizar_escuela(
    escuela_id: str,
    entrada: EscuelaUpdate,
    request: Request,
    session: Session = Depends(get_session),
):
    verificar_token(request)
    actor = obtener_actor(request.headers.get("x-actor"))

    e = session.get(Escuela, escuela_id)
    if not e:
        raise HTTPException(status_code=404, detail="no_encontrada: La escuela no existe.")

    estado_anterior = "activa" if e.activa else "inactiva"

    if entrada.nombre is not None:
        e.nombre = entrada.nombre
    if entrada.pey_api_key is not None:
        e.pey_api_key = entrada.pey_api_key
    if entrada.pey_webhook_secret is not None:
        e.pey_webhook_secret = entrada.pey_webhook_secret
    if entrada.pey_bank_account_id is not None:
        e.pey_bank_account_id = entrada.pey_bank_account_id
    if entrada.activa is not None:
        e.activa = entrada.activa
    e.updated_at = datetime.now(timezone.utc)

    session.add(e)
    session.flush()

    _anexar_evento(
        session, e.id, "escuela_actualizada", estado_anterior,
        "activa" if e.activa else "inactiva", "api", actor,
        {"nombre": e.nombre, "pey_bank_account_id": e.pey_bank_account_id},
    )
    session.commit()
    return _publicar_escuela(e)


@app.delete("/api/v1/escuelas/{escuela_id}", status_code=204)
def borrar_escuela(escuela_id: str, session: Session = Depends(get_session), request: Request = None):
    verificar_token(request)
    actor = obtener_actor(request.headers.get("x-actor"))

    e = session.get(Escuela, escuela_id)
    if not e:
        raise HTTPException(status_code=404, detail="no_encontrada: La escuela no existe.")

    estado_anterior = "activa" if e.activa else "inactiva"

    grupos = session.exec(select(Grupo).where(Grupo.escuela_id == escuela_id)).first()
    alumnos = session.exec(select(Alumno).where(Alumno.escuela_id == escuela_id)).first()
    obligaciones = session.exec(select(Obligacion).where(Obligacion.escuela_id == escuela_id)).first()
    if grupos or alumnos or obligaciones:
        raise HTTPException(
            status_code=409,
            detail="tiene_dependencias: La escuela tiene grupos, alumnos u obligaciones. Desactívala.",
        )

    session.delete(e)
    session.flush()

    _anexar_evento(
        session, escuela_id, "escuela_eliminada", estado_anterior, "eliminada",
        "api", actor, {"nombre": e.nombre},
    )
    session.commit()
    return None


# ---------------------------------------------------------------------------
# Grupos
# ---------------------------------------------------------------------------

@app.get("/api/v1/grupos")
def listar_grupos(
    pagina: int = 1,
    limite: int = 50,
    escuela_id: Optional[str] = None,
    session: Session = Depends(get_session),
    request: Request = None,
):
    verificar_token(request)
    offset = (pagina - 1) * limite
    q = select(Grupo)
    if escuela_id:
        q = q.where(Grupo.escuela_id == escuela_id)
    filas = session.exec(q.offset(offset).limit(limite + 1)).all()
    hay_mas = len(filas) > limite
    return PaginaResponse(
        datos=[_publicar_grupo(g) for g in filas[:limite]],
        pagina=pagina,
        limite=limite,
        hay_mas=hay_mas,
    )


@app.post("/api/v1/grupos", status_code=201)
def crear_grupo(entrada: GrupoCreate, request: Request, session: Session = Depends(get_session)):
    verificar_token(request)
    actor = obtener_actor(request.headers.get("x-actor"))

    g = Grupo(
        id=_nuevo_uuid(),
        escuela_id=entrada.escuela_id,
        nombre=entrada.nombre,
        ciclo=entrada.ciclo,
    )
    session.add(g)
    session.flush()

    _anexar_evento(
        session, g.id, "grupo_creado", None, "activo", "api", actor,
        {"escuela_id": entrada.escuela_id, "nombre": entrada.nombre, "ciclo": entrada.ciclo},
    )
    session.commit()
    return _publicar_grupo(g)


@app.get("/api/v1/grupos/{grupo_id}")
def obtener_grupo(grupo_id: str, session: Session = Depends(get_session), request: Request = None):
    verificar_token(request)
    g = session.get(Grupo, grupo_id)
    if not g:
        raise HTTPException(status_code=404, detail="no_encontrado: El grupo no existe.")
    return _publicar_grupo(g)


@app.patch("/api/v1/grupos/{grupo_id}")
def actualizar_grupo(
    grupo_id: str,
    entrada: GrupoUpdate,
    request: Request,
    session: Session = Depends(get_session),
):
    verificar_token(request)
    actor = obtener_actor(request.headers.get("x-actor"))

    g = session.get(Grupo, grupo_id)
    if not g:
        raise HTTPException(status_code=404, detail="no_encontrado: El grupo no existe.")

    if entrada.nombre is not None:
        g.nombre = entrada.nombre
    if entrada.ciclo is not None:
        g.ciclo = entrada.ciclo
    g.updated_at = datetime.now(timezone.utc)

    session.add(g)
    session.flush()
    _anexar_evento(
        session, g.id, "grupo_actualizado", None, None, "api", actor,
        {"nombre": g.nombre, "ciclo": g.ciclo},
    )
    session.commit()
    return _publicar_grupo(g)


@app.delete("/api/v1/grupos/{grupo_id}", status_code=204)
def borrar_grupo(grupo_id: str, session: Session = Depends(get_session), request: Request = None):
    verificar_token(request)
    actor = obtener_actor(request.headers.get("x-actor"))

    g = session.get(Grupo, grupo_id)
    if not g:
        raise HTTPException(status_code=404, detail="no_encontrado: El grupo no existe.")

    alumnos = session.exec(select(Alumno).where(Alumno.grupo_id == grupo_id)).first()
    if alumnos:
        raise HTTPException(status_code=409, detail="tiene_dependencias: El grupo tiene alumnos.")

    session.delete(g)
    session.flush()
    _anexar_evento(
        session, grupo_id, "grupo_eliminado", None, "eliminado", "api", actor,
        {"nombre": g.nombre, "escuela_id": g.escuela_id},
    )
    session.commit()
    return None


# ---------------------------------------------------------------------------
# Alumnos
# ---------------------------------------------------------------------------

@app.get("/api/v1/alumnos")
def listar_alumnos(
    pagina: int = 1,
    limite: int = 50,
    escuela_id: Optional[str] = None,
    grupo_id: Optional[str] = None,
    session: Session = Depends(get_session),
    request: Request = None,
):
    verificar_token(request)
    offset = (pagina - 1) * limite
    q = select(Alumno)
    if escuela_id:
        q = q.where(Alumno.escuela_id == escuela_id)
    if grupo_id:
        q = q.where(Alumno.grupo_id == grupo_id)
    filas = session.exec(q.offset(offset).limit(limite + 1)).all()
    hay_mas = len(filas) > limite
    return PaginaResponse(
        datos=[_publicar_alumno(a) for a in filas[:limite]],
        pagina=pagina,
        limite=limite,
        hay_mas=hay_mas,
    )


@app.post("/api/v1/alumnos", status_code=201)
def crear_alumno(entrada: AlumnoCreate, request: Request, session: Session = Depends(get_session)):
    verificar_token(request)
    actor = obtener_actor(request.headers.get("x-actor"))

    a = Alumno(
        id=_nuevo_uuid(),
        escuela_id=entrada.escuela_id,
        grupo_id=entrada.grupo_id,
        nombre=entrada.nombre,
        apellido=entrada.apellido,
        telefono_tutor=entrada.telefono_tutor,
    )
    session.add(a)
    session.flush()

    _anexar_evento(
        session, a.id, "alumno_creado", None, "activo", "api", actor,
        {"escuela_id": entrada.escuela_id, "grupo_id": entrada.grupo_id,
         "nombre": entrada.nombre, "apellido": entrada.apellido},
    )
    session.commit()
    return _publicar_alumno(a)


@app.post("/api/v1/alumnos/importar")
@app.post("/api/v1/alumnos/importar/preview")
def preview_importar_alumnos(
    escuela_id: str = Form(...),
    grupo_id: str = Form(...),
    archivo: UploadFile = File(...),
    request: Request = None,
    session: Session = Depends(get_session),
):
    """
    Lee un archivo CSV o Excel y devuelve las columnas detectadas
    y una vista previa de las primeras filas para mapeo dinámico.
    No guarda nada en la base de datos.
    """
    verificar_token(request)
    actor = obtener_actor(request.headers.get("x-actor"))

    filename = archivo.filename or ""
    extension = filename.split(".").pop().lower()

    contenido = archivo.file.read()

    if extension == "csv":
        texto = contenido.decode("utf-8")
        lector = csv.reader(io.StringIO(texto))
        filas = list(lector)
    elif extension in ("xlsx", "xls"):
        if extension == "xls":
            import xlrd

            wb = xlrd.open_workbook(file_contents=contenido)
            hoja = wb.sheet_by_index(0)
            filas = []
            for row_idx in range(hoja.nrows):
                filas.append([hoja.cell_value(row_idx, col_idx) for col_idx in range(hoja.ncols)])
        else:
            wb = openpyxl.load_workbook(io.BytesIO(contenido), data_only=True)
            hoja = wb.active
            filas = [list(f) for f in hoja.iter_rows(values_only=True)]
    else:
        raise HTTPException(
            status_code=400,
            detail="formato_no_soportado: Use un archivo .csv o .xlsx",
        )

    if len(filas) < 2:
        raise HTTPException(
            status_code=400,
            detail="archivo_vacio: El archivo no tiene datos.",
        )

    encabezados = [str(c or "").strip() for c in filas[0]]
    preview = filas[1:6]  # primeras 5 filas de datos

    return {
        "columnas": encabezados,
        "total_filas": len(filas) - 1,
        "preview": preview,
    }


@app.post("/api/v1/alumnos/importar")
def importar_alumnos(
    escuela_id: str = Form(...),
    grupo_id: str = Form(...),
    archivo: UploadFile = File(...),
    mapeo: str = Form("{}"),
    request: Request = None,
    session: Session = Depends(get_session),
):
    """
    Procesa un archivo CSV o Excel usando un mapeo de columnas definido por el usuario.
    Devuelve la lista de alumnos para revisión. No guarda en la base de datos.
    """
    verificar_token(request)
    actor = obtener_actor(request.headers.get("x-actor"))

    import json

    try:
        mapeo_columnas = json.loads(mapeo) if mapeo else {}
    except json.JSONDecodeError:
        mapeo_columnas = {}

    filename = archivo.filename or ""
    extension = filename.split(".").pop().lower()

    contenido = archivo.file.read()

    if extension == "csv":
        texto = contenido.decode("utf-8")
        lector = csv.DictReader(io.StringIO(texto))
        filas_dict = list(lector)
        columnas_disponibles = lector.fieldnames or []
    elif extension in ("xlsx", "xls"):
        if extension == "xls":
            import xlrd

            wb = xlrd.open_workbook(file_contents=contenido)
            hoja = wb.sheet_by_index(0)
            filas_raw = []
            for row_idx in range(hoja.nrows):
                filas_raw.append([hoja.cell_value(row_idx, col_idx) for col_idx in range(hoja.ncols)])
        else:
            wb = openpyxl.load_workbook(io.BytesIO(contenido), data_only=True)
            hoja = wb.active
            filas_raw = [list(f) for f in hoja.iter_rows(values_only=True)]

        if len(filas_raw) < 2:
            raise HTTPException(
                status_code=400,
                detail="archivo_vacio: El archivo no tiene datos.",
            )

        columnas_disponibles = [str(c or "").strip() for c in filas_raw[0]]
        filas_dict = []
        for fila in filas_raw[1:]:
            fila_dict = {}
            for i, col in enumerate(columnas_disponibles):
                val = fila[i] if i < len(fila) else None
                fila_dict[col] = str(val).strip() if val is not None else ""
            filas_dict.append(fila_dict)
    else:
        raise HTTPException(
            status_code=400,
            detail="formato_no_soportado: Use un archivo .csv o .xlsx",
        )

    # Mapeo: clave = campo del sistema, valor = nombre de columna en el archivo
    campo_nombre = mapeo_columnas.get("nombre", "nombre")
    campo_apellido = mapeo_columnas.get("apellido", "apellido")
    campo_telefono = mapeo_columnas.get("telefono_tutor", "telefono_tutor")

    alumnos = []
    filas_sin_nombre = 0
    filas_sin_apellido = 0

    for fila in filas_dict:
        nombre = str(fila.get(campo_nombre, "") or "").strip()
        apellido = str(fila.get(campo_apellido, "") or "").strip()
        telefono = (
            str(fila.get(campo_telefono, "") or "").strip()
            if campo_telefono and campo_telefono in fila
            else None
        )
        if not telefono:
            telefono = None

        if not nombre:
            filas_sin_nombre += 1
            continue
        if not apellido:
            filas_sin_apellido += 1
            continue

        alumnos.append(
            {
                "nombre": nombre,
                "apellido": apellido,
                "telefono_tutor": telefono,
                "escuela_id": escuela_id,
                "grupo_id": grupo_id,
            }
        )

    _anexar_evento(
        session,
        f"importar_{escuela_id}_{grupo_id}",
        "alumnos_importados_preview",
        None,
        str(len(alumnos)),
        "api",
        actor,
        {"escuela_id": escuela_id, "grupo_id": grupo_id, "total": len(alumnos), "mapeo": mapeo_columnas},
    )
    session.commit()

    return {
        "total": len(alumnos),
        "alumnos": alumnos,
        "filas_omitidas_sin_nombre": filas_sin_nombre,
        "filas_omitidas_sin_apellido": filas_sin_apellido,
    }
@app.post("/api/v1/obligaciones/generar-lote")
def generar_obligaciones_lote(
    grupo_id: str,
    concepto: str = "Colegiatura",
    periodo: str = "2026-11",
    monto_centavos: int = 350000,
    fecha_limite: Optional[str] = None,
    request: Request = None,
    session: Session = Depends(get_session),
):
    """
    Crea obligaciones para todos los alumnos de un grupo.
    Útil después de importar una lista de alumnos.
    """
    verificar_token(request)
    actor = obtener_actor(request.headers.get("x-actor"))

    grupo = session.get(Grupo, grupo_id)
    if not grupo:
        raise HTTPException(status_code=404, detail="no_encontrado: El grupo no existe.")

    alumnos = session.exec(
        select(Alumno).where(Alumno.grupo_id == grupo_id)
    ).all()

    if not alumnos:
        raise HTTPException(
            status_code=400,
            detail="sin_alumnos: El grupo no tiene alumnos asignados.",
        )

    creadas = []
    ya_existentes = 0

    for alumno in alumnos:
        # Verificar si ya existe una obligación pendiente para este alumno en este periodo
        existente = session.exec(
            select(Obligacion).where(
                Obligacion.alumno_id == alumno.id,
                Obligacion.periodo == periodo,
                Obligacion.estado == "pendiente",
            )
        ).first()
        if existente:
            ya_existentes += 1
            continue

        o = Obligacion(
            id=_nuevo_uuid(),
            alumno_id=alumno.id,
            escuela_id=alumno.escuela_id,
            concepto=concepto,
            periodo=periodo,
            monto_centavos=monto_centavos,
            estado="pendiente",
            fecha_limite=fecha_limite,
        )
        session.add(o)
        session.flush()

        _anexar_evento(
            session, o.id, "obligacion_creada", None, "pendiente", "api", actor,
            {
                "alumno_id": o.alumno_id,
                "alumno_nombre": f"{alumno.nombre} {alumno.apellido}",
                "escuela_id": o.escuela_id,
                "grupo_id": grupo_id,
                "concepto": o.concepto,
                "periodo": o.periodo,
                "monto_centavos": o.monto_centavos,
            },
        )
        creadas.append(o)

    session.commit()

    return {
        "grupo_id": grupo_id,
        "grupo_nombre": grupo.nombre,
        "ciclo": grupo.ciclo,
        "total_alumnos": len(alumnos),
        "obligaciones_creadas": len(creadas),
        "ya_existentes": ya_existentes,
        "concepto": concepto,
        "periodo": periodo,
        "monto_centavos": monto_centavos,
    }


def obtener_alumno(alumno_id: str, session: Session = Depends(get_session), request: Request = None):
    verificar_token(request)
    a = session.get(Alumno, alumno_id)
    if not a:
        raise HTTPException(status_code=404, detail="no_encontrado: El alumno no existe.")
    return _publicar_alumno(a)


@app.patch("/api/v1/alumnos/{alumno_id}")
def actualizar_alumno(
    alumno_id: str,
    entrada: AlumnoUpdate,
    request: Request,
    session: Session = Depends(get_session),
):
    verificar_token(request)
    actor = obtener_actor(request.headers.get("x-actor"))

    a = session.get(Alumno, alumno_id)
    if not a:
        raise HTTPException(status_code=404, detail="no_encontrado: El alumno no existe.")

    if entrada.nombre is not None:
        a.nombre = entrada.nombre
    if entrada.apellido is not None:
        a.apellido = entrada.apellido
    if entrada.telefono_tutor is not None:
        a.telefono_tutor = entrada.telefono_tutor
    if entrada.grupo_id is not None:
        a.grupo_id = entrada.grupo_id
    if entrada.escuela_id is not None:
        a.escuela_id = entrada.escuela_id
    a.updated_at = datetime.now(timezone.utc)

    session.add(a)
    session.flush()
    _anexar_evento(
        session, a.id, "alumno_actualizado", None, None, "api", actor,
        {"nombre": a.nombre, "apellido": a.apellido},
    )
    session.commit()
    return _publicar_alumno(a)


@app.delete("/api/v1/alumnos/{alumno_id}", status_code=204)
def borrar_alumno(alumno_id: str, session: Session = Depends(get_session), request: Request = None):
    verificar_token(request)
    actor = obtener_actor(request.headers.get("x-actor"))

    a = session.get(Alumno, alumno_id)
    if not a:
        raise HTTPException(status_code=404, detail="no_encontrado: El alumno no existe.")

    obligaciones = session.exec(select(Obligacion).where(Obligacion.alumno_id == alumno_id)).first()
    if obligaciones:
        raise HTTPException(status_code=409, detail="tiene_dependencias: El alumno tiene obligaciones.")

    session.delete(a)
    session.flush()
    _anexar_evento(
        session, alumno_id, "alumno_eliminado", None, "eliminado", "api", actor,
        {"nombre": a.nombre, "escuela_id": a.escuela_id},
    )
    session.commit()
    return None


# ---------------------------------------------------------------------------
# Obligaciones
# ---------------------------------------------------------------------------

@app.get("/api/v1/obligaciones")
def listar_obligaciones(
    pagina: int = 1,
    limite: int = 50,
    escuela_id: Optional[str] = None,
    alumno_id: Optional[str] = None,
    periodo: Optional[str] = None,
    estado: Optional[str] = None,
    session: Session = Depends(get_session),
    request: Request = None,
):
    verificar_token(request)
    offset = (pagina - 1) * limite
    q = select(Obligacion)
    if escuela_id:
        q = q.where(Obligacion.escuela_id == escuela_id)
    if alumno_id:
        q = q.where(Obligacion.alumno_id == alumno_id)
    if periodo:
        q = q.where(Obligacion.periodo == periodo)
    if estado:
        q = q.where(Obligacion.estado == estado)
    filas = session.exec(q.offset(offset).limit(limite + 1)).all()
    hay_mas = len(filas) > limite
    return PaginaResponse(
        datos=[_publicar_obligacion(o) for o in filas[:limite]],
        pagina=pagina,
        limite=limite,
        hay_mas=hay_mas,
    )


@app.post("/api/v1/obligaciones", status_code=201)
def crear_obligacion(entrada: ObligacionCreate, request: Request, session: Session = Depends(get_session)):
    verificar_token(request)
    actor = obtener_actor(request.headers.get("x-actor"))

    alumno = session.get(Alumno, entrada.alumno_id)
    if not alumno:
        raise HTTPException(status_code=404, detail="no_encontrado: El alumno no existe.")

    escuela = session.get(Escuela, alumno.escuela_id)
    if not escuela or not escuela.activa:
        raise HTTPException(status_code=409, detail="escuela_inactiva: La escuela está inactiva.")

    o = Obligacion(
        id=_nuevo_uuid(),
        alumno_id=entrada.alumno_id,
        escuela_id=alumno.escuela_id,
        concepto=entrada.concepto,
        periodo=entrada.periodo,
        monto_centavos=entrada.monto_centavos,
        estado="pendiente",
        fecha_limite=entrada.fecha_limite,
    )
    session.add(o)
    session.flush()

    _anexar_evento(
        session, o.id, "obligacion_creada", None, "pendiente", "api", actor,
        {"alumno_id": o.alumno_id, "escuela_id": o.escuela_id, "concepto": o.concepto,
         "periodo": o.periodo, "monto_centavos": o.monto_centavos},
    )
    session.commit()
    return _publicar_obligacion(o)


@app.get("/api/v1/obligaciones/{obligacion_id}")
def obtener_obligacion(obligacion_id: str, session: Session = Depends(get_session), request: Request = None):
    verificar_token(request)
    o = session.get(Obligacion, obligacion_id)
    if not o:
        raise HTTPException(status_code=404, detail="no_encontrada: La obligación no existe.")
    return _publicar_obligacion(o)


@app.patch("/api/v1/obligaciones/{obligacion_id}")
def actualizar_obligacion(
    obligacion_id: str,
    entrada: ObligacionUpdate,
    request: Request,
    session: Session = Depends(get_session),
):
    verificar_token(request)
    actor = obtener_actor(request.headers.get("x-actor"))

    o = session.get(Obligacion, obligacion_id)
    if not o:
        raise HTTPException(status_code=404, detail="no_encontrada: La obligación no existe.")
    if o.estado != "pendiente":
        raise HTTPException(status_code=409, detail="obligacion_cerrada: Solo se modifica una obligación pendiente.")

    cambios = False
    if entrada.concepto is not None and entrada.concepto != o.concepto:
        o.concepto = entrada.concepto
        cambios = True
    if entrada.monto_centavos is not None and entrada.monto_centavos != o.monto_centavos:
        o.monto_centavos = entrada.monto_centavos
        cambios = True
    if entrada.fecha_limite is not None and entrada.fecha_limite != o.fecha_limite:
        o.fecha_limite = entrada.fecha_limite
        cambios = True
    if entrada.estado is not None and entrada.estado != o.estado:
        o.estado = entrada.estado
        cambios = True
    o.updated_at = datetime.now(timezone.utc)

    if not cambios:
        return _publicar_obligacion(o)

    session.add(o)
    session.flush()
    tipo_evento = "obligacion_cancelada" if o.estado == "cancelada" else "obligacion_actualizada"
    _anexar_evento(
        session, o.id, tipo_evento, o.estado, o.estado, "api", actor,
        {"concepto": o.concepto, "periodo": o.periodo, "monto_centavos": o.monto_centavos,
         "fecha_limite": o.fecha_limite},
    )
    session.commit()
    return _publicar_obligacion(o)


@app.delete("/api/v1/obligaciones/{obligacion_id}", status_code=204)
def cancelar_obligacion(obligacion_id: str, session: Session = Depends(get_session), request: Request = None):
    """Cambia el estado a cancelada (archivado lógico)."""
    verificar_token(request)
    actor = obtener_actor(request.headers.get("x-actor"))

    o = session.get(Obligacion, obligacion_id)
    if not o:
        raise HTTPException(status_code=404, detail="no_encontrada: La obligación no existe.")
    if o.estado != "pendiente":
        raise HTTPException(status_code=409, detail="obligacion_cerrada: Solo se puede cancelar una obligación pendiente.")

    o.estado = "cancelada"
    o.updated_at = datetime.now(timezone.utc)
    session.add(o)
    session.flush()
    _anexar_evento(
        session, o.id, "obligacion_cancelada", "pendiente", "cancelada", "api", actor,
        {"concepto": o.concepto, "periodo": o.periodo},
    )
    session.commit()
    return None


# ---------------------------------------------------------------------------
# Cobros (CoDi / Pey)
# ---------------------------------------------------------------------------

@app.get("/api/v1/cobros")
def listar_cobros(
    pagina: int = 1,
    limite: int = 50,
    escuela_id: Optional[str] = None,
    obligacion_id: Optional[str] = None,
    session: Session = Depends(get_session),
    request: Request = None,
):
    verificar_token(request)
    offset = (pagina - 1) * limite
    q = select(CobroCodi)
    if escuela_id:
        q = q.where(CobroCodi.escuela_id == escuela_id)
    if obligacion_id:
        q = q.where(CobroCodi.obligacion_id == obligacion_id)
    filas = session.exec(q.offset(offset).limit(limite + 1)).all()
    hay_mas = len(filas) > limite

    datos = []
    for c in filas[:limite]:
        cobro_dict = _publicar_cobro(c).model_dump()
        obligacion = session.get(Obligacion, c.obligacion_id)
        cobro_dict["alumno_id"] = obligacion.alumno_id if obligacion else None
        datos.append(cobro_dict)

    return PaginaResponse(
        datos=datos,
        pagina=pagina,
        limite=limite,
        hay_mas=hay_mas,
    )


@app.post("/api/v1/cobros")
def emitir_cobro(
    entrada: CobroCreate,
    request: Request,
    session: Session = Depends(get_session),
):
    """
    Emite un cobro CoDi llamando a Pey.
    Requiere autorización previa (X-Actor) e idempotency-key opcional para reintentos.

    Si ya existe un cobro con la misma Idempotency-Key, devuelve 200 OK con el
    cobro existente (no lo duplica). Si se crea uno nuevo, devuelve 201 Created.
    """
    verificar_token(request)
    actor = obtener_actor(request.headers.get("x-actor"))
    idempotencia = obtener_idempotencia(request.headers.get("idempotency-key"))

    # Idempotencia: si ya existe un cobro con esta llave, devolverlo con 200
    if idempotencia:
        existente = session.exec(
            select(CobroCodi).where(CobroCodi.idempotencia == idempotencia)
        ).first()
        if existente:
            if existente.obligacion_id != entrada.obligacion_id:
                raise HTTPException(status_code=409, detail="idempotencia_ajena: Esa llave ya se usó en otro cobro.")
            return _publicar_cobro(existente)

    o = session.get(Obligacion, entrada.obligacion_id)
    if not o:
        raise HTTPException(status_code=404, detail="no_encontrada: La obligación no existe.")
    if o.estado != "pendiente":
        raise HTTPException(status_code=409, detail="obligacion_cerrada: Solo se emite cobro de una obligación pendiente.")

    alumno = session.get(Alumno, o.alumno_id)
    escuela = session.get(Escuela, o.escuela_id)
    if not alumno or not escuela:
        raise HTTPException(status_code=409, detail="datos_incompletos: La obligación no tiene alumno o escuela.")
    if not escuela.activa:
        raise HTTPException(status_code=409, detail="escuela_inactiva: La escuela está inactiva.")

    # Generar num_ref (secuencia numérica de 7 dígitos para CoDi/Banxico)
    num_ref = str(abs(hash(f"{o.id}{_ahora_iso()}")) % 10000000).zfill(7)

    # Verificar que no haya un cobro emitido abierto para esta obligación
    existente_abierto = session.exec(
        select(CobroCodi).where(CobroCodi.obligacion_id == o.id, CobroCodi.estado == "emitido")
    ).first()
    if existente_abierto:
        raise HTTPException(status_code=409, detail="cobro_ya_emitido: Ya existe un cobro emitido para esta obligación.")

    # Llamar a Pey para crear el QR
    try:
        qr = crear_qr_codi(
            escuela.pey_api_key,
            SolicitudQr(
                amount=centavos_a_pesos(o.monto_centavos),
                concept=f"{o.concepto} · {alumno.nombre} {alumno.apellido}"[:140],
                expiration=entrada.expiracion_segundos,
                num_ref=num_ref,
                generate_image=entrada.generar_imagen,
                bank_account_id=escuela.pey_bank_account_id,
                metadata={
                    "obligacion_id": o.id,
                    "alumno_id": o.alumno_id,
                    "escuela_id": o.escuela_id,
                },
            ),
        )
    except PeyError as e:
        raise HTTPException(status_code=e.status, detail=f"{e.codigo}: {e.mensaje}")

    c = CobroCodi(
        id=_nuevo_uuid(),
        obligacion_id=o.id,
        escuela_id=escuela.id,
        pey_qr_id=qr.id,
        qr_string=qr.qr_string,
        qr_imagen=qr.qr_imagen,
        num_ref=num_ref,
        monto_centavos=o.monto_centavos,
        concepto=f"{o.concepto} · {alumno.nombre} {alumno.apellido}"[:140],
        expiracion_segundos=entrada.expiracion_segundos,
        estado="emitido",
        idempotencia=idempotencia,
    )
    session.add(c)
    session.flush()

    o.estado = "cobro_emitido"
    o.updated_at = datetime.now(timezone.utc)
    session.add(o)

    _anexar_evento(
        session, o.id, "cobro_emitido", "pendiente", "cobro_emitido", "api", actor,
        {"cobro_id": c.id, "pey_qr_id": c.pey_qr_id, "num_ref": c.num_ref,
         "monto_centavos": c.monto_centavos, "concepto": c.concepto},
    )
    session.commit()
    return JSONResponse(status_code=201, content=_publicar_cobro(c).model_dump())


@app.get("/api/v1/cobros/{cobro_id}")
def obtener_cobro(cobro_id: str, session: Session = Depends(get_session), request: Request = None):
    verificar_token(request)
    c = session.get(CobroCodi, cobro_id)
    if not c:
        raise HTTPException(status_code=404, detail="no_encontrado: El cobro no existe.")
    return _publicar_cobro(c)


# ---------------------------------------------------------------------------
# Bitácora de auditoría
# ---------------------------------------------------------------------------

@app.get("/api/v1/bitacora")
def listar_bitacora(
    pagina: int = 1,
    limite: int = 50,
    operacion_id: Optional[str] = None,
    session: Session = Depends(get_session),
    request: Request = None,
):
    verificar_token(request)
    offset = (pagina - 1) * limite
    q = select(AuditLedger)
    if operacion_id:
        q = q.where(AuditLedger.operacion_id == operacion_id)
    q = q.order_by(AuditLedger.id.desc())
    filas = session.exec(q.offset(offset).limit(limite + 1)).all()
    hay_mas = len(filas) > limite

    datos = []
    for f in filas[:limite]:
        datos.append(EventoBitacora(
            id=f.id,
            operacion_id=f.operacion_id,
            ocurrido_en=f.ocurrido_en,
            tipo_evento=f.tipo_evento,
            estado_anterior=f.estado_anterior,
            estado_nuevo=f.estado_nuevo,
            origen=f.origen,
            transaccion_id=f.transaccion_id,
            actor=f.actor,
            payload=json.loads(f.payload),
            entrega_id=f.entrega_id,
            hash_previo=f.hash_previo,
            hash=f.hash,
        ))
    return PaginaResponse(
        datos=datos,
        pagina=pagina,
        limite=limite,
        hay_mas=hay_mas,
    )


@app.get("/api/v1/bitacora/verificar")
def verificar_bitacora(session: Session = Depends(get_session), request: Request = None):
    verificar_token(request)
    filas = session.exec(select(AuditLedger).order_by(AuditLedger.id.asc())).all()
    previo = GENESIS
    for f in filas:
        cuerpo = {
            "actor": f.actor,
            "entregaId": f.entrega_id,
            "estadoAnterior": f.estado_anterior,
            "estadoNuevo": f.estado_nuevo,
            "ocurridoEn": f.ocurrido_en,
            "operacionId": f.operacion_id,
            "origen": f.origen,
            "payload": json.loads(f.payload),
            "tipoEvento": f.tipo_evento,
            "transaccionId": f.transaccion_id,
        }
        esperado = hashear_evento(previo, cuerpo)
        if f.hash_previo != previo or f.hash != esperado:
            return {"integra": False, "eventos": len(filas), "roto_en": f.id}
        previo = f.hash
    return {"integra": True, "eventos": len(filas), "roto_en": None}


# ---------------------------------------------------------------------------
# Webhook de Pey
# ---------------------------------------------------------------------------

@app.post("/api/webhooks/pey/{escuela_id}")
async def recibir_webhook_pey(
    escuela_id: str,
    request: Request,
    session: Session = Depends(get_session),
):
    """
    Pey llama aquí cuando el QR se paga.
    Valida firma (Standard Webhooks), cruza monto y referencia, y concilia.
    """
    escuela = session.get(Escuela, escuela_id)
    if not escuela:
        raise HTTPException(status_code=404, detail="no_encontrada: La escuela del webhook no existe.")
    if not escuela.activa:
        raise HTTPException(status_code=409, detail="escuela_inactiva: La escuela está inactiva.")

    cuerpo_bytes = await request.body()
    cuerpo_str = cuerpo_bytes.decode("utf-8")

    # Verificar firma
    try:
        entrega_id = verificar_firma_pey(escuela.pey_webhook_secret, cuerpo_str, dict(request.headers))
    except FirmaInvalida as e:
        raise HTTPException(status_code=401, detail=f"{e.codigo}: {e.mensaje}")

    try:
        evento = json.loads(cuerpo_str)
    except json.JSONDecodeError:
        raise HTTPException(status_code=400, detail="json_invalido: El webhook no trae JSON.")

    tipo = evento.get("type", "") if isinstance(evento, dict) else ""

    if tipo != "codi.qr.payment_received":
        try:
            _anexar_evento(
                session, escuela_id, "webhook_ignorado", None, None, "webhook", "pey:webhook",
                {"type": tipo}, entrega_id=entrega_id,
            )
            session.commit()
        except Exception:
            session.rollback()
        return {"resultado": "ignorado"}

    codi_qr_id = evento.get("codiQrId")
    num_ref = evento.get("numRef")
    amount = evento.get("amount")
    transaction_id = evento.get("transactionId")
    date_paid = evento.get("datePaid")

    if not codi_qr_id or not num_ref or amount is None or not transaction_id:
        raise HTTPException(status_code=422, detail="webhook_invalido: Faltan campos del QR CoDi.")

    cobro = session.exec(
        select(CobroCodi).where(
            CobroCodi.pey_qr_id == codi_qr_id,
            CobroCodi.escuela_id == escuela_id,
        )
    ).first()

    if not cobro:
        raise HTTPException(status_code=404, detail="cobro_desconocido: El QR de este aviso no está registrado.")

    if cobro.estado == "pagado" and cobro.pey_transaction_id == transaction_id:
        return {"resultado": "repetido"}

    centavos_recibido = pesos_a_centavos(float(amount))
    cuadra = centavos_recibido == cobro.monto_centavos and num_ref == cobro.num_ref

    if cobro.estado == "pagado" or not cuadra:
        tipo_evento = "pago_duplicado_ignorado" if cobro.estado == "pagado" else "pago_observado"
        _anexar_evento(
            session, cobro.obligacion_id, tipo_evento, cobro.estado, cobro.estado,
            "webhook", "pey:webhook",
            {
                "cobro_id": cobro.id,
                "pey_qr_id": codi_qr_id,
                "monto_centavos_recibido": centavos_recibido,
                "monto_centavos_esperado": cobro.monto_centavos,
                "num_ref_recibida": num_ref,
                "num_ref_esperada": cobro.num_ref,
            },
            transaccion_id=transaction_id, entrega_id=entrega_id,
        )
        session.commit()
        return {"resultado": "observado"}

    obligacion = session.get(Obligacion, cobro.obligacion_id)
    if not obligacion or obligacion.estado != "cobro_emitido":
        _anexar_evento(
            session, cobro.obligacion_id, "pago_observado",
            obligacion.estado if obligacion else None,
            obligacion.estado if obligacion else None,
            "webhook", "pey:webhook",
            {"cobro_id": cobro.id, "motivo": "la obligación no estaba en cobro_emitido"},
            transaccion_id=transaction_id, entrega_id=entrega_id,
        )
        session.commit()
        return {"resultado": "observado"}

    pagado_en = datetime.fromtimestamp(
        date_paid / 1000 if isinstance(date_paid, (int, float)) and date_paid > 1e12 else date_paid,
        tz=timezone.utc,
    )

    cobro.estado = "pagado"
    cobro.pey_transaction_id = transaction_id
    cobro.pagado_en = pagado_en
    session.add(cobro)

    obligacion.estado = "pagada"
    obligacion.updated_at = datetime.now(timezone.utc)
    session.add(obligacion)

    _anexar_evento(
        session, obligacion.id, "pago_confirmado", "cobro_emitido", "pagada", "webhook",
        "pey:webhook",
        {
            "cobro_id": cobro.id,
            "pey_qr_id": codi_qr_id,
            "monto_centavos": centavos_recibido,
            "num_ref": num_ref,
            "pagado_en": pagado_en.isoformat(),
        },
        transaccion_id=transaction_id, entrega_id=entrega_id,
    )
    session.commit()
    return {"resultado": "pagada"}
