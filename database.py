from sqlmodel import Session, SQLModel, create_engine

engine = create_engine("sqlite:///database.db")


def crear_tablas():
    SQLModel.metadata.create_all(engine)


def get_session():
    with Session(engine) as session:
        yield session
