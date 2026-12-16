import sys
import time
from datetime import datetime, timedelta, timezone

import jwt
import requests

import config

API = "http://localhost:8000"
ADMIN = "admin"
SUFIJO = str(int(time.time()))[-5:]
LECTOR = f"lector{SUFIJO}"
EDITOR = f"editor{SUFIJO}"
BLOQUEO = f"bloqueo{SUFIJO}"
TEMPORAL = f"temporal{SUFIJO}"
CLAVE = "GaleriaSegura2026"

resultados = []
hallazgos = []


def prueba(codigo, nombre, esperado, respuesta):
    obtenido = respuesta.status_code
    estado = "PASA" if obtenido == esperado else "FALLA"
    resultados.append((codigo, nombre, estado))
    print(f"[{codigo}] {nombre}")
    print(f"      esperado={esperado}  obtenido={obtenido}  -> {estado}\n")


def hallazgo(codigo, nombre, codigo_debil, respuesta):
    obtenido = respuesta.status_code
    estado = "DEBILIDAD CONFIRMADA" if obtenido == codigo_debil else "NO REPRODUCIDA"
    hallazgos.append((codigo, nombre, estado))
    print(f"[{codigo}] {nombre}")
    print(f"      obtenido={obtenido}  -> {estado}\n")


def login(usuario, clave):
    return requests.post(f"{API}/login", data={"username": usuario, "password": clave})


def token(usuario, clave):
    respuesta = login(usuario, clave).json()
    return {"Authorization": f"Bearer {respuesta['access_token']}"}


def token_manual(usuario, rol, minutos, secreto):
    datos = {"sub": usuario, "role": rol, "exp": datetime.now(timezone.utc) + timedelta(minutes=minutos)}
    return {"Authorization": f"Bearer {jwt.encode(datos, secreto, algorithm='HS256')}"}


def registrar(usuario, clave):
    datos = {"username": usuario, "email": f"{usuario}@galeria.com", "password": clave}
    return requests.post(f"{API}/register/", json=datos)


def subir(encabezados, nombre, contenido, tipo):
    archivo = {"file": (nombre, contenido, tipo)}
    datos = {"titulo": "Imagen de prueba", "categoria": "Otros"}
    return requests.post(f"{API}/upload-image/", headers=encabezados, files=archivo, data=datos)


def editar(encabezados, id_imagen):
    datos = {"title": "Título editado", "category": "Otros", "description": "Prueba de edición"}
    return requests.put(f"{API}/images/{id_imagen}", headers=encabezados, json=datos)


def id_usuario(encabezados, nombre):
    for u in requests.get(f"{API}/users/", headers=encabezados).json():
        if u["username"] == nombre:
            return u["id"]
    return 0


def main():
    if len(sys.argv) < 2:
        print("Uso: python pruebas_seguridad.py <clave_del_admin>")
        sys.exit(1)
    clave_admin = sys.argv[1]

    for nombre in (LECTOR, EDITOR, BLOQUEO, TEMPORAL):
        registrar(nombre, CLAVE)
    h_admin = token(ADMIN, clave_admin)
    requests.put(f"{API}/users/{id_usuario(h_admin, EDITOR)}/role", json={"role": "editor"}, headers=h_admin)

    h_lector = token(LECTOR, CLAVE)
    h_editor = token(EDITOR, CLAVE)
    with open("img/campus-quito.jpg", "rb") as f:
        imagen = f.read()

    print("PRUEBAS DE SEGURIDAD - GALERÍA CLOUD SEGURA (FASE 4)\n")

    prueba("PG-01", "Login con credenciales válidas", 200, login(LECTOR, CLAVE))
    prueba("PG-02", "Login con contraseña incorrecta", 401, login(LECTOR, "ClaveErronea123"))
    prueba("PG-03", "Registro con contraseña corta", 400, registrar(f"corta{SUFIJO}", "abc123"))

    respuesta = requests.get(f"{API}/users/", headers=h_admin)
    estado = "PASA" if CLAVE not in respuesta.text and "hashed_password" not in respuesta.text else "FALLA"
    resultados.append(("PG-04", "Contraseña y hash no expuestos en la API", estado))
    print(f"[PG-04] Contraseña y hash no expuestos en la API -> {estado}\n")

    prueba("PG-05", "Acceso a la galería sin token", 401, requests.get(f"{API}/images/"))
    prueba("PG-06", "Acceso con token alterado", 401,
           requests.get(f"{API}/images/", headers={"Authorization": "Bearer token.falso.123"}))
    prueba("PG-07", "Lector consulta la galería", 200, requests.get(f"{API}/images/", headers=h_lector))
    prueba("PG-08", "Lector intenta subir una imagen", 403, subir(h_lector, "foto.jpg", imagen, "image/jpeg"))
    prueba("PG-09", "Lector intenta ver los usuarios", 403, requests.get(f"{API}/users/", headers=h_lector))
    subida = subir(h_editor, "campus.jpg", imagen, "image/jpeg")
    prueba("PG-10", "Editor sube una imagen válida", 201, subida)
    id_imagen = subida.json().get("id", 0)
    prueba("PG-11", "Editor sube un archivo .exe", 400,
           subir(h_editor, "virus.exe", b"MZ\x90\x00", "application/octet-stream"))
    prueba("PG-12", "Editor sube un archivo falso renombrado como .png", 400,
           subir(h_editor, "falso.png", b"<?php echo 'hola'; ?>", "image/png"))
    prueba("PG-13", "Editor sube una imagen mayor a 10 MB", 413,
           subir(h_editor, "grande.jpg", imagen + b"0" * (10 * 1024 * 1024), "image/jpeg"))

    for _ in range(5):
        login(BLOQUEO, "ClaveErronea123")
    prueba("PG-14", "Login después de 5 intentos fallidos", 423, login(BLOQUEO, CLAVE))

    prueba("PG-15", "Lector intenta editar una imagen", 403, editar(h_lector, id_imagen))
    prueba("PG-16", "Editor edita una imagen", 200, editar(h_editor, id_imagen))
    prueba("PG-17", "Editor intenta eliminar una imagen", 403,
           requests.delete(f"{API}/images/{id_imagen}", headers=h_editor))
    prueba("PG-18", "Administrador elimina una imagen", 200,
           requests.delete(f"{API}/images/{id_imagen}", headers=h_admin))

    prueba("PG-19", "Registro con un usuario que ya existe", 409, registrar(LECTOR, CLAVE))
    prueba("PG-20", "Acceso con un token vencido", 401,
           requests.get(f"{API}/images/", headers=token_manual(LECTOR, "lector", -1, config.JWT_SECRET)))
    prueba("PG-21", "Token falsificado con rol administrador y otra clave", 401,
           requests.get(f"{API}/users/", headers=token_manual(ADMIN, "administrador", 30, "clave-falsa-que-no-es-la-del-servidor-2026")))
    prueba("PG-22", "Editor intenta darse el rol de administrador", 403,
           requests.put(f"{API}/users/{id_usuario(h_admin, EDITOR)}/role", json={"role": "administrador"}, headers=h_editor))
    prueba("PG-23", "Administrador cambia el rol de un usuario", 200,
           requests.put(f"{API}/users/{id_usuario(h_admin, TEMPORAL)}/role", json={"role": "editor"}, headers=h_admin))

    requests.put(f"{API}/users/{id_usuario(h_admin, TEMPORAL)}/active", json={"is_active": False}, headers=h_admin)
    prueba("PG-24", "Login de una cuenta desactivada", 403, login(TEMPORAL, CLAVE))
    requests.put(f"{API}/users/{id_usuario(h_admin, BLOQUEO)}/active", json={"is_active": True}, headers=h_admin)
    prueba("PG-25", "Login después de que el administrador desbloquea la cuenta", 200, login(BLOQUEO, CLAVE))
    prueba("PG-26", "Administrador intenta desactivar su propia cuenta", 400,
           requests.put(f"{API}/users/{id_usuario(h_admin, ADMIN)}/active", json={"is_active": False}, headers=h_admin))
    prueba("PG-27", "Archivo con doble extensión foto.jpg.exe", 400,
           subir(h_editor, "foto.jpg.exe", b"MZ\x90\x00", "application/octet-stream"))
    prueba("PG-28", "Ejecutable renombrado como foto.exe.jpg", 400,
           subir(h_editor, "foto.exe.jpg", b"MZ\x90\x00" + b"0" * 100, "image/jpeg"))

    print("HALLAZGOS\n")
    hallazgo("H-01", "El token sigue siendo válido después de cerrar sesión", 200,
             requests.get(f"{API}/images/", headers=h_lector))
    hallazgo("H-02", "Se acepta una contraseña común (Password1234)", 201,
             registrar(f"comun{SUFIJO}", "Password1234"))
    falso_webp = b"RIFF\x24\x00\x00\x00WAVEfmt " + b"\x00" * 64
    respuesta = subir(h_editor, "audio.webp", falso_webp, "image/webp")
    hallazgo("H-03", "Se acepta un archivo de audio renombrado como .webp", 201, respuesta)
    if respuesta.status_code == 201:
        requests.delete(f"{API}/images/{respuesta.json()['id']}", headers=h_admin)
    hallazgo("H-04", "La cuenta desactivada revela que la contraseña era correcta (403 en vez de 401)", 403,
             login(TEMPORAL, CLAVE))

    print("RESUMEN DE PRUEBAS")
    for codigo, nombre, estado in resultados:
        print(f"{codigo}  {estado}  {nombre}")
    aprobadas = sum(1 for r in resultados if r[2] == "PASA")
    print(f"\nAprobadas: {aprobadas} de {len(resultados)}\n")

    print("RESUMEN DE HALLAZGOS")
    for codigo, nombre, estado in hallazgos:
        print(f"{codigo}  {estado}  {nombre}")


main()
