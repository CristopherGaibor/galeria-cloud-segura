from pathlib import Path

import boto3
from sqlmodel import Session, select

import config
from database import crear_tablas, engine
from models import ImageItem
from rutas.imagenes import url_s3

IMAGENES = [
    ("aula-simulacion.jpg", "Aula con sala de simulación", "Infraestructura", "Cristopher Gaibor",
     "Aula con sillas frente a una sala de simulación separada por vidrio, con una pantalla que muestra su interior."),
    ("panel-institucional.jpg", "Panel institucional", "Eventos", "Luis Quilumbaquin",
     "Panel con cuatro expositores frente a un público en un salón."),
    ("campus-quito.jpg", "Campus Quito", "Infraestructura", "Cristopher Gaibor",
     "Vista aérea de los edificios del campus Quito."),
    ("credencial-digital.jpg", "Credencial digital", "Identificaciones", "Luis Quilumbaquin",
     "Captura de una credencial digital con foto y código QR."),
    ("uide-connect.jpg", "UIDE Connect, 5.ª edición", "Eventos", "Cristopher Gaibor",
     "Afiche del evento UIDE Connect del 23 al 25 de septiembre."),
    ("cuestionario-costeo.jpg", "Cuestionario 9 de costeo", "Documentos", "Luis Quilumbaquin",
     "Captura de un cuestionario finalizado con calificación."),
    ("challenge-land.jpg", "Challenge Land", "Eventos", "Cristopher Gaibor",
     "Afiche del evento Challenge Land con horarios de actividades."),
    ("promocion-posgrados.jpg", "Promoción de posgrados", "Otros", "Luis Quilumbaquin",
     "Afiche de promoción de posgrados."),
]


def main():
    if not config.S3_BUCKET:
        print("Falta S3_BUCKET_NAME en el archivo .env")
        return

    crear_tablas()
    s3 = boto3.client("s3", region_name=config.AWS_REGION)

    with Session(engine) as session:
        for archivo, titulo, categoria, autor, descripcion in IMAGENES:
            ruta = Path("img") / archivo
            clave = f"{config.CATEGORIAS[categoria]}/{archivo}"
            s3.upload_file(str(ruta), config.S3_BUCKET, clave, ExtraArgs={"ContentType": "image/jpeg"})
            url = url_s3(clave)
            print(f"Subida: {clave}")

            if session.exec(select(ImageItem).where(ImageItem.url == url)).first():
                continue
            session.add(ImageItem(
                title=titulo,
                category=categoria,
                description=descripcion,
                filename=archivo,
                size=ruta.stat().st_size,
                url=url,
                uploaded_by=autor,
            ))
        session.commit()

    print("Listo. Las 8 imágenes están en el bucket y registradas en la base de datos.")


main()
