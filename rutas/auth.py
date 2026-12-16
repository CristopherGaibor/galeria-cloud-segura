from datetime import datetime, timedelta

from fastapi import APIRouter, Depends, HTTPException
from fastapi.security import OAuth2PasswordRequestForm
from sqlmodel import Session, select

import config
from database import get_session
from models import RegistroUsuario, User, UsuarioPublico
from seguridad import (
    crear_token,
    encriptar_clave,
    registrar_evento,
    usuario_actual,
    validar_clave,
    verificar_clave,
)

router = APIRouter(tags=["Autenticación"])


@router.post("/register/", status_code=201)
def registrar(datos: RegistroUsuario, session: Session = Depends(get_session)):
    username = datos.username.strip()
    email = datos.email.strip()

    if len(username) < 3 or len(username) > 30:
        raise HTTPException(400, "El usuario debe tener de 3 a 30 caracteres.")
    if "@" not in email or "." not in email:
        raise HTTPException(400, "Correo electrónico no válido.")
    validar_clave(datos.password)
    if session.exec(select(User).where(User.username == username)).first():
        raise HTTPException(409, "El nombre de usuario ya existe.")

    usuario = User(
        username=username,
        email=email,
        hashed_password=encriptar_clave(datos.password),
        role="lector",
    )
    session.add(usuario)
    session.commit()
    session.refresh(usuario)
    registrar_evento("INFO", f"REGISTRO usuario={usuario.username}")
    return {"id": usuario.id, "username": usuario.username, "role": usuario.role}


@router.post("/login")
def login(form: OAuth2PasswordRequestForm = Depends(), session: Session = Depends(get_session)):
    usuario = session.exec(select(User).where(User.username == form.username)).first()
    ahora = datetime.now()

    if not usuario:
        registrar_evento("WARNING", f"LOGIN_FALLIDO usuario={form.username}")
        raise HTTPException(401, "Usuario o contraseña incorrectos.")

    if usuario.locked_until and usuario.locked_until > ahora:
        minutos = int((usuario.locked_until - ahora).total_seconds() // 60) + 1
        registrar_evento("WARNING", f"LOGIN_BLOQUEADO usuario={usuario.username}")
        raise HTTPException(423, f"Cuenta bloqueada por intentos fallidos. Intenta de nuevo en {minutos} minuto(s).")

    if not verificar_clave(form.password, usuario.hashed_password):
        usuario.failed_attempts += 1
        if usuario.failed_attempts >= config.MAX_INTENTOS:
            usuario.locked_until = ahora + timedelta(minutes=config.MINUTOS_BLOQUEO)
            usuario.failed_attempts = 0
            registrar_evento("WARNING", f"CUENTA_BLOQUEADA usuario={usuario.username}")
        else:
            registrar_evento("WARNING", f"LOGIN_FALLIDO usuario={usuario.username} intento={usuario.failed_attempts}")
        session.add(usuario)
        session.commit()
        raise HTTPException(401, "Usuario o contraseña incorrectos.")

    if not usuario.is_active:
        registrar_evento("WARNING", f"LOGIN_CUENTA_INACTIVA usuario={usuario.username}")
        raise HTTPException(403, "Tu cuenta está desactivada. Contacta al administrador.")

    usuario.failed_attempts = 0
    usuario.locked_until = None
    session.add(usuario)
    session.commit()
    registrar_evento("INFO", f"LOGIN_OK usuario={usuario.username}")
    return {
        "access_token": crear_token(usuario),
        "token_type": "bearer",
        "username": usuario.username,
        "role": usuario.role,
    }


@router.get("/me", response_model=UsuarioPublico)
def mi_perfil(usuario: User = Depends(usuario_actual)):
    return usuario
