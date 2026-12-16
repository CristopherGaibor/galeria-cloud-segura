from datetime import datetime

from pydantic import BaseModel
from sqlmodel import Field, SQLModel


class User(SQLModel, table=True):
    id: int | None = Field(default=None, primary_key=True)
    username: str = Field(unique=True)
    email: str
    hashed_password: str
    role: str = "lector"
    is_active: bool = True
    failed_attempts: int = 0
    locked_until: datetime | None = None


class ImageItem(SQLModel, table=True):
    id: int | None = Field(default=None, primary_key=True)
    title: str
    category: str
    description: str = ""
    filename: str
    size: int
    url: str
    uploaded_by: str
    created_at: datetime = Field(default_factory=datetime.now)


class EdicionImagen(BaseModel):
    title: str
    category: str
    description: str = ""


class RegistroUsuario(BaseModel):
    username: str
    email: str
    password: str


class CambioRol(BaseModel):
    role: str


class CambioEstado(BaseModel):
    is_active: bool


class UsuarioPublico(BaseModel):
    id: int
    username: str
    email: str
    role: str
    is_active: bool
    locked_until: datetime | None = None
