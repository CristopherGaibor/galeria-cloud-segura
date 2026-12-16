# Galería Cloud Segura

Proyecto Integrador del equipo CloudWare (UIDE). Galería de imágenes con control de acceso por roles e integración con Amazon S3.

Integrantes: Cristopher Andrés Gaibor Torres y Luis Francisco Quilumbaquin Chavez.

## Arquitectura

1. Frontend: HTML, CSS y jQuery, alojado en un bucket de S3 con sitio web estático.
2. Backend: API con FastAPI, SQLModel y SQLite.
3. Almacenamiento: las imágenes se guardan en un bucket de S3 mediante boto3.
4. Seguridad: contraseñas con bcrypt, tokens JWT, roles (lector, editor y administrador), bloqueo de cuenta tras 5 intentos fallidos y registro de eventos.

## Estructura

| Ruta | Contenido |
|---|---|
| `index.html`, `crear-cuenta.html`, `galeria.html`, `detalle.html`, `registro.html`, `usuarios.html`, `error.html` | Páginas del sitio |
| `css/`, `js/`, `img/` | Estilos, scripts (jQuery y `app.js`) e imágenes del sitio |
| `main.py`, `config.py`, `database.py`, `models.py`, `seguridad.py` | Núcleo de la API |
| `rutas/` | Endpoints de autenticación, imágenes y usuarios |
| `s3/` | Políticas y CORS de los buckets |
| `pruebas_seguridad.py` | Pruebas de seguridad |
| `crear_usuarios_app.py` | Crea los usuarios de la aplicación |
| `cargar_imagenes.py` | Carga las imágenes iniciales |

## Ejecución local

1. Crear y activar el entorno virtual:

```
python -m venv venv
venv\Scripts\activate
```

2. Instalar dependencias:

```
pip install -r requirements.txt
```

3. Copiar `.env.example` a `.env` y completar los valores (credenciales de AWS, nombre del bucket, `JWT_SECRET` y `ADMIN_PASSWORD`).
4. Iniciar la API:

```
uvicorn main:app --reload
```

La API queda en `http://localhost:8000` y la documentación en `http://localhost:8000/docs`.

5. Abrir `index.html` o el sitio publicado en S3.

El archivo `.env` contiene credenciales y no se sube al repositorio.
