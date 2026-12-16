import uuid
from pathlib import Path

import boto3
from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from sqlmodel import Session, select

import config
from database import get_session
from models import EdicionImagen, ImageItem, User
from seguridad import registrar_evento, usuario_actual, verificar_rol

router = APIRouter(tags=["Imágenes"])

FORMATOS = {
    ".jpg": ("image/jpeg", b"\xff\xd8\xff"),
    ".jpeg": ("image/jpeg", b"\xff\xd8\xff"),
    ".png": ("image/png", b"\x89PNG"),
    ".webp": ("image/webp", b"RIFF"),
}

CARPETA_LOCAL = Path("uploads")


async def validar_imagen(archivo):
    extension = Path(archivo.filename).suffix.lower()
    if extension not in FORMATOS:
        raise HTTPException(400, "Formato no permitido. Usa JPG, PNG o WEBP.")

    tipo, firma = FORMATOS[extension]
    if archivo.content_type != tipo:
        raise HTTPException(400, "El tipo del archivo no coincide con su extensión.")

    contenido = await archivo.read()
    if len(contenido) > config.TAMANO_MAXIMO:
        raise HTTPException(413, "El archivo supera el máximo de 10 MB.")
    if not contenido.startswith(firma):
        raise HTTPException(400, "El contenido del archivo no corresponde a una imagen válida.")
    return contenido, extension


def url_s3(clave):
    return f"https://{config.S3_BUCKET}.s3.{config.AWS_REGION}.amazonaws.com/{clave}"


def guardar_imagen(contenido, clave, tipo):
    if config.S3_BUCKET:
        s3 = boto3.client("s3", region_name=config.AWS_REGION)
        s3.put_object(Bucket=config.S3_BUCKET, Key=clave, Body=contenido, ContentType=tipo)
        return url_s3(clave)

    destino = CARPETA_LOCAL / clave
    destino.parent.mkdir(parents=True, exist_ok=True)
    destino.write_bytes(contenido)
    return f"http://localhost:8000/uploads/{clave}"


def borrar_archivo(url):
    if config.S3_BUCKET and url.startswith(url_s3("")):
        s3 = boto3.client("s3", region_name=config.AWS_REGION)
        s3.delete_object(Bucket=config.S3_BUCKET, Key=url[len(url_s3("")):])
        return
    local = CARPETA_LOCAL / url.split("/uploads/")[-1]
    if local.exists():
        local.unlink()


@router.get("/images/", response_model=list[ImageItem])
def listar_imagenes(session: Session = Depends(get_session), usuario: User = Depends(usuario_actual)):
    verificar_rol(usuario, ["lector", "editor", "administrador"])
    return session.exec(select(ImageItem).order_by(ImageItem.created_at.desc())).all()


@router.get("/images/{image_id}", response_model=ImageItem)
def ver_imagen(image_id: int, session: Session = Depends(get_session), usuario: User = Depends(usuario_actual)):
    verificar_rol(usuario, ["lector", "editor", "administrador"])
    imagen = session.get(ImageItem, image_id)
    if not imagen:
        raise HTTPException(404, "Imagen no encontrada.")
    return imagen


@router.post("/upload-image/", status_code=201)
async def subir_imagen(
    file: UploadFile = File(...),
    titulo: str = Form(...),
    categoria: str = Form(...),
    descripcion: str = Form(""),
    session: Session = Depends(get_session),
    usuario: User = Depends(usuario_actual),
):
    verificar_rol(usuario, ["editor", "administrador"])
    titulo = titulo.strip()
    if not titulo:
        raise HTTPException(400, "El título es obligatorio.")
    if categoria not in config.CATEGORIAS:
        raise HTTPException(400, f"Categoría no válida. Usa: {', '.join(config.CATEGORIAS)}.")

    contenido, extension = await validar_imagen(file)
    clave = f"{config.CATEGORIAS[categoria]}/{uuid.uuid4().hex}{extension}"

    try:
        url = guardar_imagen(contenido, clave, FORMATOS[extension][0])
    except Exception:
        registrar_evento("ERROR", f"ERROR_SUBIDA usuario={usuario.username}")
        raise HTTPException(500, "No se pudo guardar la imagen.")

    imagen = ImageItem(
        title=titulo,
        category=categoria,
        description=descripcion.strip()[:300],
        filename=Path(file.filename).name,
        size=len(contenido),
        url=url,
        uploaded_by=usuario.username,
    )
    session.add(imagen)
    session.commit()
    session.refresh(imagen)
    registrar_evento("INFO", f"SUBIDA_OK usuario={usuario.username} archivo={clave}")
    return imagen


@router.put("/images/{image_id}", response_model=ImageItem)
def editar_imagen(image_id: int, datos: EdicionImagen, session: Session = Depends(get_session), usuario: User = Depends(usuario_actual)):
    verificar_rol(usuario, ["editor", "administrador"])
    imagen = session.get(ImageItem, image_id)
    if not imagen:
        raise HTTPException(404, "Imagen no encontrada.")

    titulo = datos.title.strip()
    if not titulo:
        raise HTTPException(400, "El título es obligatorio.")
    if datos.category not in config.CATEGORIAS:
        raise HTTPException(400, f"Categoría no válida. Usa: {', '.join(config.CATEGORIAS)}.")

    imagen.title = titulo
    imagen.category = datos.category
    imagen.description = datos.description.strip()[:300]
    session.add(imagen)
    session.commit()
    session.refresh(imagen)
    registrar_evento("INFO", f"IMAGEN_EDITADA usuario={usuario.username} id={image_id}")
    return imagen


@router.delete("/images/{image_id}")
def eliminar_imagen(image_id: int, session: Session = Depends(get_session), usuario: User = Depends(usuario_actual)):
    verificar_rol(usuario, ["administrador"])
    imagen = session.get(ImageItem, image_id)
    if not imagen:
        raise HTTPException(404, "Imagen no encontrada.")

    try:
        borrar_archivo(imagen.url)
    except Exception:
        registrar_evento("ERROR", f"ERROR_ELIMINAR usuario={usuario.username} id={image_id}")
        raise HTTPException(500, "No se pudo eliminar la imagen del almacenamiento.")

    session.delete(imagen)
    session.commit()
    registrar_evento("INFO", f"IMAGEN_ELIMINADA usuario={usuario.username} id={image_id} titulo={imagen.title}")
    return {"mensaje": f"Imagen '{imagen.title}' eliminada."}
