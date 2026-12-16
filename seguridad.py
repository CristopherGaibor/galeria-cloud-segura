from datetime import datetime, timedelta, timezone

import bcrypt
import jwt
from fastapi import Depends, HTTPException
from fastapi.security import OAuth2PasswordBearer
from sqlmodel import Session, select

import config
from database import engine, get_session
from models import User

oauth2_scheme = OAuth2PasswordBearer(tokenUrl="login")


def registrar_evento(nivel, mensaje):
    linea = f"{datetime.now():%Y-%m-%d %H:%M:%S} | {nivel} | {mensaje}"
    print(linea)
    with open("seguridad.log", "a", encoding="utf-8") as archivo:
        archivo.write(linea + "\n")


def encriptar_clave(clave):
    return bcrypt.hashpw(clave.encode(), bcrypt.gensalt()).decode()


def verificar_clave(clave, clave_encriptada):
    return bcrypt.checkpw(clave.encode(), clave_encriptada.encode())


def validar_clave(clave):
    if len(clave) < config.LONGITUD_MINIMA_CLAVE:
        raise HTTPException(400, f"La contraseña debe tener al menos {config.LONGITUD_MINIMA_CLAVE} caracteres.")
    tiene_letra = any(c.isalpha() for c in clave)
    tiene_numero = any(c.isdigit() for c in clave)
    if not tiene_letra or not tiene_numero:
        raise HTTPException(400, "La contraseña debe combinar letras y números.")


def crear_token(usuario):
    datos = {
        "sub": usuario.username,
        "role": usuario.role,
        "exp": datetime.now(timezone.utc) + timedelta(minutes=config.JWT_EXPIRA_MINUTOS),
    }
    return jwt.encode(datos, config.JWT_SECRET, algorithm=config.JWT_ALGORITMO)


def usuario_actual(token: str = Depends(oauth2_scheme), session: Session = Depends(get_session)):
    try:
        datos = jwt.decode(token, config.JWT_SECRET, algorithms=[config.JWT_ALGORITMO])
    except jwt.PyJWTError:
        registrar_evento("WARNING", "TOKEN_RECHAZADO")
        raise HTTPException(401, "Token inválido o expirado. Inicia sesión de nuevo.")

    usuario = session.exec(select(User).where(User.username == datos["sub"])).first()
    if not usuario or not usuario.is_active:
        raise HTTPException(401, "Token inválido o expirado. Inicia sesión de nuevo.")
    return usuario


def verificar_rol(usuario, roles_permitidos):
    if usuario.role not in roles_permitidos:
        registrar_evento("WARNING", f"ACCESO_DENEGADO usuario={usuario.username} rol={usuario.role}")
        raise HTTPException(403, f"Acceso denegado: tu rol ({usuario.role}) no tiene permiso para esta acción.")


def crear_admin():
    with Session(engine) as session:
        existe = session.exec(select(User).where(User.role == "administrador")).first()
        if existe:
            return
        admin = User(
            username=config.ADMIN_USERNAME,
            email=config.ADMIN_EMAIL,
            hashed_password=encriptar_clave(config.ADMIN_PASSWORD),
            role="administrador",
        )
        session.add(admin)
        session.commit()
        registrar_evento("INFO", f"ADMIN_CREADO usuario={admin.username}")
