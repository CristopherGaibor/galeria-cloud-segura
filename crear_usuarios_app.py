from getpass import getpass

from fastapi import HTTPException
from sqlmodel import Session, select

from database import crear_tablas, engine
from models import User
from seguridad import crear_admin, encriptar_clave, validar_clave

USUARIOS = [
    ("psalas", "Pedro Salas", "GS_GCS_Lectores", "lector", True),
    ("sleon", "Sofía León", "GS_GCS_Lectores", "lector", True),
    ("mvega", "Marta Vega", "GS_GCS_Lectores", "lector", False),
    ("lquilumbaquin", "Luis Francisco Quilumbaquin Chavez", "GS_GCS_Editores", "editor", True),
    ("dparedes", "Diego Paredes", "GS_GCS_Editores", "editor", True),
    ("cgaibor", "Cristopher Andrés Gaibor Torres", "GS_GCS_Administradores", "administrador", True),
]


def main():
    crear_tablas()
    crear_admin()
    clave = getpass("Contraseña para los usuarios del dominio en la aplicación: ")
    try:
        validar_clave(clave)
    except HTTPException as error:
        print(error.detail)
        return

    print()
    print(f"{'Usuario':<15}{'Nombre':<38}{'Grupo en AD':<25}{'Rol en la app':<15}{'Estado'}")
    with Session(engine) as session:
        for usuario, nombre, grupo, rol, activo in USUARIOS:
            cuenta = session.exec(select(User).where(User.username == usuario)).first()
            if cuenta:
                cuenta.role = rol
                cuenta.is_active = activo
                cuenta.hashed_password = encriptar_clave(clave)
                cuenta.failed_attempts = 0
                cuenta.locked_until = None
            else:
                cuenta = User(
                    username=usuario,
                    email=f"{usuario}@adlab.local",
                    hashed_password=encriptar_clave(clave),
                    role=rol,
                    is_active=activo,
                )
            session.add(cuenta)
            print(f"{usuario:<15}{nombre:<38}{grupo:<25}{rol:<15}{'Activa' if activo else 'Inactiva'}")
        session.commit()

    print()
    print("Listo. Los usuarios del dominio quedaron registrados en la aplicación con el mismo rol.")


main()