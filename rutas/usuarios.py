from fastapi import APIRouter, Depends, HTTPException
from sqlmodel import Session, select

import config
from database import get_session
from models import CambioEstado, CambioRol, User, UsuarioPublico
from seguridad import registrar_evento, usuario_actual, verificar_rol

router = APIRouter(tags=["Usuarios"])


@router.get("/users/", response_model=list[UsuarioPublico])
def listar_usuarios(session: Session = Depends(get_session), admin: User = Depends(usuario_actual)):
    verificar_rol(admin, ["administrador"])
    return session.exec(select(User)).all()


@router.put("/users/{user_id}/role", response_model=UsuarioPublico)
def cambiar_rol(
    user_id: int,
    datos: CambioRol,
    session: Session = Depends(get_session),
    admin: User = Depends(usuario_actual),
):
    verificar_rol(admin, ["administrador"])
    if datos.role not in config.ROLES:
        raise HTTPException(400, f"Rol no válido. Usa: {', '.join(config.ROLES)}.")

    usuario = session.get(User, user_id)
    if not usuario:
        raise HTTPException(404, "Usuario no encontrado.")

    usuario.role = datos.role
    session.add(usuario)
    session.commit()
    session.refresh(usuario)
    registrar_evento("INFO", f"ROL_CAMBIADO por={admin.username} usuario={usuario.username} nuevo={datos.role}")
    return usuario


@router.put("/users/{user_id}/active", response_model=UsuarioPublico)
def cambiar_estado(
    user_id: int,
    datos: CambioEstado,
    session: Session = Depends(get_session),
    admin: User = Depends(usuario_actual),
):
    verificar_rol(admin, ["administrador"])
    usuario = session.get(User, user_id)
    if not usuario:
        raise HTTPException(404, "Usuario no encontrado.")
    if usuario.id == admin.id and not datos.is_active:
        raise HTTPException(400, "No puedes desactivar tu propia cuenta.")

    usuario.is_active = datos.is_active
    if datos.is_active:
        usuario.failed_attempts = 0
        usuario.locked_until = None
    session.add(usuario)
    session.commit()
    session.refresh(usuario)
    registrar_evento("INFO", f"ESTADO_CAMBIADO por={admin.username} usuario={usuario.username} activo={datos.is_active}")
    return usuario
