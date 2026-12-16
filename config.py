import os

from dotenv import load_dotenv

load_dotenv()

JWT_SECRET = os.getenv("JWT_SECRET")
JWT_ALGORITMO = "HS256"
JWT_EXPIRA_MINUTOS = int(os.getenv("JWT_EXPIRA_MINUTOS", "30"))

ADMIN_USERNAME = os.getenv("ADMIN_USERNAME", "admin")
ADMIN_EMAIL = os.getenv("ADMIN_EMAIL", "admin@galeria.com")
ADMIN_PASSWORD = os.getenv("ADMIN_PASSWORD")

MAX_INTENTOS = 5
MINUTOS_BLOQUEO = 15
LONGITUD_MINIMA_CLAVE = 10
TAMANO_MAXIMO = 10 * 1024 * 1024

ROLES = ["lector", "editor", "administrador"]

CATEGORIAS = {
    "Documentos": "documentos",
    "Identificaciones": "identificaciones",
    "Eventos": "eventos",
    "Infraestructura": "infraestructura",
    "Otros": "otros",
}

S3_BUCKET = os.getenv("S3_BUCKET_NAME", "")
AWS_REGION = os.getenv("AWS_REGION", "us-east-1")

ORIGENES_CORS = [o.strip() for o in os.getenv("CORS_ORIGINS", "http://localhost:5500").split(",")]

if not JWT_SECRET or not ADMIN_PASSWORD:
    raise RuntimeError("Faltan JWT_SECRET o ADMIN_PASSWORD en el archivo .env")
