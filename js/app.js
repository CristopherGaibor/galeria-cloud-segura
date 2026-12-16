const API_URL = "http://localhost:8000";
const TAMANO_MAXIMO = 10 * 1024 * 1024;
const FORMATOS = ["image/jpeg", "image/png", "image/webp"];
const MENSAJE_SIN_CONEXION = "No se pudo conectar con la API. Verifica que el servidor local esté en ejecución en http://localhost:8000.";

const ETIQUETAS_ROL = { lector: "Lector", editor: "Editor", administrador: "Administrador" };
const COLOR_ROL = { administrador: "badge--violeta", editor: "badge--azul", lector: "badge--gris" };
const PERMISOS_PAGINA = {
    "registro.html": ["editor", "administrador"],
    "usuarios.html": ["administrador"],
};
const PAGINAS_PUBLICAS = ["index.html", "crear-cuenta.html", ""];

let imagenesCargadas = [];
let temporizadorBusqueda = null;

function almacenSesion() {
    return localStorage.getItem("token") ? localStorage : sessionStorage;
}

function guardarSesion(datos, recordar) {
    sessionStorage.clear();
    localStorage.clear();
    const almacen = recordar ? localStorage : sessionStorage;
    almacen.setItem("token", datos.access_token);
    almacen.setItem("usuario", datos.username);
    almacen.setItem("rol", datos.role);
}

function obtenerToken() {
    return almacenSesion().getItem("token");
}

function cerrarSesion() {
    sessionStorage.clear();
    localStorage.clear();
    window.location.href = "index.html";
}

function urlLogin(motivo) {
    const parametros = new URLSearchParams();
    if (motivo) parametros.set("motivo", motivo);
    const pagina = paginaActual();
    if (pagina && !PAGINAS_PUBLICAS.includes(pagina)) parametros.set("volver", pagina + window.location.search);
    const texto = parametros.toString();
    return texto ? `index.html?${texto}` : "index.html";
}

function destinoTrasLogin() {
    const volver = new URLSearchParams(window.location.search).get("volver") || "";
    return /^(galeria|detalle|registro|usuarios)\.html(\?[\w=&.-]*)?$/.test(volver) ? volver : "galeria.html";
}

function encabezadosAuth() {
    const token = obtenerToken();
    return token ? { Authorization: `Bearer ${token}` } : {};
}

function peticion(ruta, opciones = {}) {
    return new Promise((resolver, rechazar) => {
        $.ajax({
            url: `${API_URL}${ruta}`,
            method: opciones.method || "GET",
            headers: encabezadosAuth(),
            data: opciones.data,
            contentType: opciones.contentType,
            processData: opciones.processData,
            dataType: "json",
        })
            .done((datos) => resolver(datos))
            .fail((xhr) => {
                if (xhr.status === 0) {
                    rechazar(new Error(MENSAJE_SIN_CONEXION));
                    return;
                }
                if (xhr.status === 401 && ruta !== "/login") {
                    sessionStorage.clear();
                    localStorage.clear();
                    window.location.href = urlLogin("expirada");
                    rechazar(new Error("No autenticado"));
                    return;
                }
                const datos = xhr.responseJSON || {};
                const detalle = Array.isArray(datos.detail) ? "Datos no válidos." : datos.detail;
                rechazar(new Error(detalle || `Error ${xhr.status}`));
            });
    });
}

function peticionJson(ruta, metodo, objeto) {
    return peticion(ruta, {
        method: metodo,
        data: JSON.stringify(objeto),
        contentType: "application/json",
    });
}

function mostrarMensaje(id, texto, tipo) {
    const $caja = $(`#${id}`);
    if (!$caja.length) return;
    const colores = { error: "#B91C1C", ok: "#15803D", info: "#475569" };
    $caja.text(texto).css("color", colores[tipo] || colores.ok);
}

function limpiarMensaje(id) {
    $(`#${id}`).empty();
}

function crearElemento(etiqueta, clase, texto) {
    const $el = $(`<${etiqueta}>`);
    if (clase) $el.addClass(clase);
    if (texto !== undefined) $el.text(texto);
    return $el;
}

function tamanoLegible(bytes) {
    return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

function fechaCorta(texto) {
    return new Date(texto).toLocaleDateString("es-EC", { day: "2-digit", month: "short" });
}

function fechaLarga(texto) {
    return new Date(texto).toLocaleDateString("es-EC", { day: "2-digit", month: "short", year: "numeric" });
}

function iniciales(nombre) {
    const partes = nombre.split(/[\s._-]+/).filter(Boolean);
    const texto = partes.length > 1 ? partes[0][0] + partes[1][0] : nombre.slice(0, 2);
    return texto.toUpperCase();
}

function paginaActual() {
    return window.location.pathname.split("/").pop();
}

async function iniciarSesion(evento) {
    evento.preventDefault();
    const usuario = $("#usuario").val().trim();
    const clave = $("#clave").val();

    if (!usuario || !clave) {
        mostrarMensaje("loginMensaje", "Ingresa tu usuario y tu contraseña.", "error");
        return;
    }

    const $boton = $(evento.target).find('button[type="submit"]').prop("disabled", true);
    mostrarMensaje("loginMensaje", "Verificando credenciales…", "info");
    try {
        const datos = await peticion("/login", {
            method: "POST",
            data: { username: usuario, password: clave },
        });
        guardarSesion(datos, $("#recordar").is(":checked"));
        window.location.href = destinoTrasLogin();
    } catch (error) {
        mostrarMensaje("loginMensaje", error.message, "error");
        $boton.prop("disabled", false);
    }
}

function leerDatosImagen() {
    const titulo = $("#titulo").val().trim();
    const categoria = $("#categoria").val();
    const descripcion = $("#descripcion").val().trim();

    if (!titulo) throw new Error("Escribe el título de la imagen.");
    if (!categoria) throw new Error("Selecciona una categoría.");
    if (descripcion.length > 300) throw new Error("La descripción no puede superar los 300 caracteres.");
    return { titulo, categoria, descripcion };
}

function idEnEdicion() {
    if (paginaActual() !== "registro.html") return null;
    return new URLSearchParams(window.location.search).get("id");
}

function validarImagen() {
    const archivo = $("#archivo")[0].files[0];

    if (!archivo) throw new Error("Selecciona una imagen primero.");
    if (!FORMATOS.includes(archivo.type)) throw new Error("Formato no permitido. Usa JPG, PNG o WEBP.");
    if (archivo.size > TAMANO_MAXIMO) throw new Error("El archivo supera el máximo de 10 MB.");
    const { titulo, categoria, descripcion } = leerDatosImagen();

    const formulario = new FormData();
    formulario.append("file", archivo);
    formulario.append("titulo", titulo);
    formulario.append("categoria", categoria);
    formulario.append("descripcion", descripcion);
    return formulario;
}

async function prepararEdicion() {
    const id = idEnEdicion();
    if (!id || !$("#formImagen").length) return;

    $("h1").first().text("Editar información");
    $(".encabezado-pagina p").first().text("Actualiza el título, la categoría o la descripción de la imagen.");
    $("#formImagen button[type='submit']").text("Guardar cambios");
    $("#t-imagen").text("Imagen actual");
    $(".zona-carga").hide();
    $(".acciones a.btn").attr("href", `detalle.html?id=${encodeURIComponent(id)}`);
    mostrarMensaje("subidaMensaje", "Cargando datos de la imagen…", "info");

    try {
        const img = await peticion(`/images/${encodeURIComponent(id)}`);
        $("#titulo").val(img.title);
        $("#categoria").val(img.category);
        $("#descripcion").val(img.description || "").trigger("input");
        const $caja = $("#archivoSeleccionado");
        $caja.find(".archivo__miniatura").attr("src", img.url);
        $caja.find(".archivo__datos strong").text(img.filename);
        $caja.find(".archivo__datos small").text(tamanoLegible(img.size));
        $("#quitarArchivo").hide();
        $caja.prop("hidden", false);
        limpiarMensaje("subidaMensaje");
    } catch (error) {
        $("#formImagen button[type='submit']").prop("disabled", true);
        mostrarMensaje("subidaMensaje", error.message, "error");
    }
}

async function guardarEdicion(id) {
    const datos = leerDatosImagen();
    mostrarMensaje("subidaMensaje", "Guardando cambios…", "info");
    await peticionJson(`/images/${encodeURIComponent(id)}`, "PUT", {
        title: datos.titulo,
        category: datos.categoria,
        description: datos.descripcion,
    });
    mostrarMensaje("subidaMensaje", "Cambios guardados correctamente. Volviendo al detalle…", "ok");
    setTimeout(() => { window.location.href = `detalle.html?id=${encodeURIComponent(id)}`; }, 1200);
}

async function registrarImagen(evento) {
    evento.preventDefault();
    const $boton = $(evento.target).find('button[type="submit"]');
    $boton.prop("disabled", true);
    const idEdicion = idEnEdicion();
    if (idEdicion) {
        try {
            await guardarEdicion(idEdicion);
        } catch (error) {
            mostrarMensaje("subidaMensaje", error.message, "error");
            $boton.prop("disabled", false);
        }
        return;
    }
    try {
        const formulario = validarImagen();
        mostrarMensaje("subidaMensaje", "Registrando imagen…", "info");
        await peticion("/upload-image/", {
            method: "POST",
            data: formulario,
            contentType: false,
            processData: false,
        });
        mostrarMensaje("subidaMensaje", "Imagen registrada correctamente. Actualizando la galería…", "ok");
        setTimeout(() => { window.location.href = "galeria.html"; }, 1200);
    } catch (error) {
        mostrarMensaje("subidaMensaje", error.message, "error");
        $boton.prop("disabled", false);
    }
}

function mostrarArchivoElegido() {
    const $caja = $("#archivoSeleccionado");
    if (!$caja.length) return;
    const archivo = $("#archivo")[0].files[0];
    if (!archivo) {
        $caja.prop("hidden", true);
        return;
    }
    $caja.find(".archivo__miniatura").attr("src", URL.createObjectURL(archivo));
    $caja.find(".archivo__datos strong").text(archivo.name);
    $caja.find(".archivo__datos small").text(tamanoLegible(archivo.size));
    $caja.prop("hidden", false);
}

function habilitarArrastrarArchivo() {
    const $zona = $(".zona-carga");
    if (!$zona.length) return;
    $zona.on("dragenter dragover", (evento) => {
        evento.preventDefault();
        $zona.addClass("zona-carga--activa");
    });
    $zona.on("dragleave drop", () => $zona.removeClass("zona-carga--activa"));
    $zona.on("drop", (evento) => {
        evento.preventDefault();
        const archivos = evento.originalEvent.dataTransfer.files;
        if (!archivos.length) return;
        $("#archivo")[0].files = archivos;
        mostrarArchivoElegido();
    });
}

function leerFiltros() {
    return {
        texto: ($("#buscar").val() || "").trim().toLowerCase(),
        categoria: $("#categoria").val() || "",
        orden: $("#orden").val() || "recientes",
    };
}

function aplicarFiltrosDesdeUrl() {
    const parametros = new URLSearchParams(window.location.search);
    $("#buscar").val(parametros.get("q") || "");
    $("#categoria").val(parametros.get("categoria") || "");
    $("#orden").val(parametros.get("orden") || "recientes");
}

function marcarCategoriaActiva(categoria) {
    $(".categorias .chip").each(function () {
        const $chip = $(this);
        const activo = ($chip.data("categoria") || "") === categoria;
        $chip.toggleClass("chip--activo", activo);
        if (activo) $chip.attr("aria-current", "true");
        else $chip.removeAttr("aria-current");
    });
}

function filtrarImagenes(imagenes, filtros) {
    let lista = imagenes.filter((img) => {
        const contenido = [img.title, img.category, img.description, img.uploaded_by].join(" ").toLowerCase();
        const coincideTexto = contenido.includes(filtros.texto);
        const coincideCategoria = !filtros.categoria || img.category === filtros.categoria;
        return coincideTexto && coincideCategoria;
    });

    if (filtros.orden === "antiguas") lista = lista.reverse();
    if (filtros.orden === "nombre") lista.sort((x, y) => x.title.localeCompare(y.title));
    if (filtros.orden === "tamano") lista.sort((x, y) => y.size - x.size);
    return lista;
}

function crearTarjeta(img) {
    const $foto = $("<img>", {
        class: "tarjeta__imagen",
        src: img.url,
        alt: img.title,
    }).attr({ width: 800, height: 500, loading: "lazy" });

    const $etiquetas = crearElemento("p", "tarjeta__etiquetas").append(
        crearElemento("span", "badge badge--azul", img.category),
        crearElemento("span", "tarjeta__tamano", tamanoLegible(img.size))
    );

    const $avatar = crearElemento("span", "avatar avatar--xs", iniciales(img.uploaded_by)).attr("aria-hidden", "true");
    const $responsable = crearElemento("p", "tarjeta__responsable").append($avatar, document.createTextNode(`${img.uploaded_by} · ${fechaCorta(img.created_at)}`));

    const $info = crearElemento("div", "tarjeta__info").append(crearElemento("h3", "", img.title), $etiquetas);
    if (img.description) $info.append(crearElemento("p", "tarjeta__descripcion", img.description));
    $info.append($responsable);

    const $enlace = $("<a>", { class: "tarjeta__enlace", href: `detalle.html?id=${img.id}` }).append($foto, $info);
    return $("<li>").append(crearElemento("article", "tarjeta").append($enlace));
}

function renderizarGaleria() {
    const filtros = leerFiltros();
    const lista = filtrarImagenes(imagenesCargadas, filtros);

    marcarCategoriaActiva(filtros.categoria);
    $("#rejilla").empty().append(lista.map(crearTarjeta));
    $('.categorias .chip[data-categoria=""]').text(`Todas (${imagenesCargadas.length})`);
    $("#totalImagenes").text(`Mostrando ${lista.length} de ${imagenesCargadas.length} imágenes`);

    if (imagenesCargadas.length === 0) {
        mostrarMensaje("galeriaMensaje", "Todavía no hay imágenes registradas.", "info");
    } else if (lista.length === 0) {
        mostrarMensaje("galeriaMensaje", "No hay imágenes que coincidan con la búsqueda.", "error");
    } else {
        limpiarMensaje("galeriaMensaje");
    }
}

function mostrarErrorGaleria(error) {
    $("#rejilla").empty();
    $("#totalImagenes").text("");
    mostrarMensaje("galeriaMensaje", error.message, "error");
    const $reintentar = crearElemento("button", "btn btn--secundario btn--chico", "Reintentar").attr("type", "button");
    $reintentar.css("margin-left", "12px").on("click", cargarGaleriaEnPantalla);
    $("#galeriaMensaje").append($reintentar);
}

async function cargarGaleriaEnPantalla() {
    const $rejilla = $("#rejilla");
    if (!$rejilla.length) return;

    $rejilla.attr("aria-busy", "true").empty();
    $("#totalImagenes").text("");
    mostrarMensaje("galeriaMensaje", "Cargando imágenes…", "info");

    try {
        imagenesCargadas = await peticion("/images/");
        renderizarGaleria();
    } catch (error) {
        mostrarErrorGaleria(error);
    } finally {
        $rejilla.removeAttr("aria-busy");
    }
}

function enlazarFiltros() {
    if (!$("#rejilla").length) return;

    aplicarFiltrosDesdeUrl();

    $("#buscar").on("input", () => {
        clearTimeout(temporizadorBusqueda);
        temporizadorBusqueda = setTimeout(renderizarGaleria, 200);
    });
    $("#categoria, #orden").on("change", renderizarGaleria);
    $("#limpiarFiltros").on("click", () => {
        $("#buscar").val("");
        $("#categoria").val("");
        $("#orden").val("recientes");
        renderizarGaleria();
    });
    $("form.filtros").on("submit", (evento) => {
        evento.preventDefault();
        renderizarGaleria();
    });
    $(".categorias .chip").on("click", function (evento) {
        evento.preventDefault();
        $("#categoria").val($(this).data("categoria") || "");
        renderizarGaleria();
    });
}

async function cargarDetalle() {
    const $titulo = $("#detTitulo");
    if (!$titulo.length) return;

    const id = new URLSearchParams(window.location.search).get("id");
    if (!id) {
        window.location.href = "galeria.html";
        return;
    }

    $titulo.text("Cargando…");
    mostrarMensaje("detalleMensaje", "Cargando información de la imagen…", "info");

    try {
        const img = await peticion(`/images/${encodeURIComponent(id)}`);
        document.title = `${img.title} | Galería Cloud Segura`;
        $titulo.text(img.title);
        $(".breadcrumb li").last().text(img.title);
        $("#detBadge").text(img.category);
        $("#detDescripcion").text(img.description || "Sin descripción.");
        $("#detCategoria").text(img.category);
        $("#detFormato").text(img.filename.split(".").pop().toUpperCase());
        $("#detTamano").text(tamanoLegible(img.size));
        $("#detFecha").text(fechaLarga(img.created_at));
        $("#detCodigo").text(`IMG-${String(img.id).padStart(5, "0")}`);
        $("#detClave").text(new URL(img.url).pathname.slice(1));
        $("#detResponsable").text(img.uploaded_by);
        $("#detIniciales").text(iniciales(img.uploaded_by));
        $("#detDescargar").attr("href", img.url).on("click", (evento) => {
            evento.preventDefault();
            descargarImagen(img);
        });
        $("a[data-roles][href='registro.html']").attr("href", `registro.html?id=${img.id}`);

        $("#detImagen")
            .attr("alt", img.title)
            .on("load", function () {
                $("#detResolucion").text(`${this.naturalWidth} × ${this.naturalHeight} px`);
            })
            .attr("src", img.url);

        limpiarMensaje("detalleMensaje");
        $("#detCompartir").on("click", () => compartirImagen(img));
        $("#detEliminar").on("click", () => pedirConfirmacionEliminar(img));
    } catch (error) {
        $titulo.text("Imagen no disponible");
        mostrarMensaje("detalleMensaje", error.message, "error");
    }
}

function copiarConCampo(texto) {
    const $campo = $("<textarea>").val(texto).css({ position: "fixed", opacity: 0 }).appendTo("body");
    $campo[0].select();
    let copiado = false;
    try {
        copiado = document.execCommand("copy");
    } catch (error) {
        copiado = false;
    }
    $campo.remove();
    return copiado;
}

async function copiarTexto(texto) {
    if (navigator.clipboard && window.isSecureContext) {
        try {
            await navigator.clipboard.writeText(texto);
            return;
        } catch (error) {
        }
    }
    if (!copiarConCampo(texto)) throw new Error("No se pudo copiar el enlace.");
}

async function compartirImagen(img) {
    try {
        await copiarTexto(img.url);
        mostrarMensaje("detalleMensaje", `Enlace directo de la imagen copiado: ${img.url}`, "ok");
    } catch (error) {
        mostrarMensaje("detalleMensaje", `No se pudo copiar automáticamente. Copia este enlace: ${img.url}`, "error");
    }
}

async function descargarImagen(img) {
    try {
        const respuesta = await fetch(img.url);
        if (!respuesta.ok) throw new Error("No se pudo descargar la imagen.");
        const direccion = URL.createObjectURL(await respuesta.blob());
        const enlace = $("<a>").attr({ href: direccion, download: img.filename }).appendTo("body");
        enlace[0].click();
        enlace.remove();
        setTimeout(() => URL.revokeObjectURL(direccion), 1000);
    } catch (error) {
        window.open(img.url, "_blank", "noopener");
    }
}

function restablecerEliminar() {
    $("#detCancelarEliminar").remove();
    $("#detEliminar").data("confirmar", false).text("Eliminar imagen");
    limpiarMensaje("detalleMensaje");
}

function pedirConfirmacionEliminar(img) {
    const $boton = $("#detEliminar");
    if ($boton.data("confirmar")) {
        eliminarImagen(img);
        return;
    }
    $boton.data("confirmar", true).text("Confirmar eliminación");
    const $cancelar = crearElemento("button", "btn btn--secundario btn--completo", "Cancelar")
        .attr({ type: "button", id: "detCancelarEliminar" })
        .on("click", restablecerEliminar);
    $boton.after($cancelar);
    mostrarMensaje("detalleMensaje", `¿Eliminar "${img.title}"? Esta acción no se puede deshacer desde la aplicación.`, "error");
}

async function eliminarImagen(img) {
    $("#detCancelarEliminar").remove();
    const $boton = $("#detEliminar").prop("disabled", true);
    try {
        const respuesta = await peticion(`/images/${img.id}`, { method: "DELETE" });
        mostrarMensaje("detalleMensaje", `${respuesta.mensaje} Redirigiendo a la galería…`, "ok");
        setTimeout(() => { window.location.href = "galeria.html"; }, 1200);
    } catch (error) {
        mostrarMensaje("detalleMensaje", error.message, "error");
        $boton.prop("disabled", false).data("confirmar", false).text("Eliminar imagen");
    }
}

async function registrarUsuario(evento) {
    evento.preventDefault();
    const username = $("#regUser").val().trim();
    const email = $("#regEmail").val().trim();
    const password = $("#regPassword").val();

    if (!username || !email || !password) {
        mostrarMensaje("regMensaje", "Completa todos los campos.", "error");
        return;
    }
    if (password.length < 10 || !/[A-Za-z]/.test(password) || !/\d/.test(password)) {
        mostrarMensaje("regMensaje", "La contraseña debe tener al menos 10 caracteres, con letras y números.", "error");
        return;
    }

    try {
        const datos = await peticionJson("/register/", "POST", { username, email, password });
        mostrarMensaje("regMensaje", `Cuenta ${datos.username} creada con rol ${ETIQUETAS_ROL[datos.role] || datos.role}. Ya puedes iniciar sesión.`, "ok");
        evento.target.reset();
    } catch (error) {
        mostrarMensaje("regMensaje", error.message, "error");
    }
}

const USUARIOS_POR_PAGINA = 8;
let usuariosCargados = [];
let paginaUsuarios = 1;

function estadoUsuario(u) {
    const bloqueado = u.locked_until && new Date(u.locked_until) > new Date();
    if (!u.is_active) return ["badge--gris", "Inactivo"];
    if (bloqueado) return ["badge--rojo", "Bloqueado"];
    return ["badge--verde", "Activo"];
}

function crearFilaUsuario(u) {
    const $celdaUsuario = crearElemento("td").attr("data-label", "Usuario").append(
        crearElemento("div", "usuario").append(
            crearElemento("span", "avatar avatar--azul avatar--md", iniciales(u.username)),
            $("<p>").append(crearElemento("strong", "", u.username), crearElemento("small", "", u.email))
        )
    );

    const $celdaRol = crearElemento("td").attr("data-label", "Rol").append(
        crearElemento("span", `badge ${COLOR_ROL[u.role] || "badge--gris"}`, ETIQUETAS_ROL[u.role] || u.role)
    );

    const estado = estadoUsuario(u);
    const $celdaEstado = crearElemento("td").attr("data-label", "Estado").append(crearElemento("span", `badge ${estado[0]}`, estado[1]));

    const $celdaId = crearElemento("td", "", String(u.id)).attr("data-label", "ID");

    const $selector = $("<select>").attr("aria-label", `Rol de ${u.username}`);
    Object.keys(ETIQUETAS_ROL).forEach((rol) => {
        $selector.append($("<option>", { value: rol, text: ETIQUETAS_ROL[rol], selected: rol === u.role }));
    });
    const $guardar = crearElemento("button", "btn btn--secundario btn--chico", "Guardar rol").attr("type", "button")
        .on("click", () => cambiarRol(u.id, $selector.val()));
    const $acciones = crearElemento("div", "acciones-fila").append($selector, $guardar);

    if (estado[1] === "Bloqueado") {
        $acciones.append(
            crearElemento("button", "btn btn--exito btn--chico", "Desbloquear").attr("type", "button")
                .on("click", () => cambiarEstado(u.id, true, "desbloqueada"))
        );
    }
    $acciones.append(
        crearElemento("button", `btn btn--chico ${u.is_active ? "btn--peligro" : "btn--exito"}`, u.is_active ? "Desactivar" : "Activar")
            .attr("type", "button")
            .on("click", () => cambiarEstado(u.id, !u.is_active))
    );
    const $celdaAcciones = crearElemento("td").attr("data-label", "Acciones").append($acciones);

    return $("<tr>").append($celdaUsuario, $celdaRol, $celdaEstado, $celdaId, $celdaAcciones);
}

function filtrarUsuarios() {
    const texto = ($("#buscar-usuario").val() || "").trim().toLowerCase();
    const rol = $("#filtro-rol").val() || "";
    const estado = $("#filtro-estado").val() || "";
    return usuariosCargados.filter((u) => {
        const coincideTexto = `${u.username} ${u.email}`.toLowerCase().includes(texto);
        const coincideRol = !rol || u.role === rol;
        const coincideEstado = !estado || estadoUsuario(u)[1] === estado;
        return coincideTexto && coincideRol && coincideEstado;
    });
}

function renderizarUsuarios() {
    const lista = filtrarUsuarios();
    const paginas = Math.max(1, Math.ceil(lista.length / USUARIOS_POR_PAGINA));
    paginaUsuarios = Math.min(paginaUsuarios, paginas);
    const inicio = (paginaUsuarios - 1) * USUARIOS_POR_PAGINA;
    const visibles = lista.slice(inicio, inicio + USUARIOS_POR_PAGINA);

    $("#tablaUsuarios").empty().append(visibles.map(crearFilaUsuario));
    $("#usuariosAnterior").prop("disabled", paginaUsuarios <= 1);
    $("#usuariosSiguiente").prop("disabled", paginaUsuarios >= paginas);
    $("#totalUsuarios").text(
        lista.length
            ? `Mostrando ${inicio + 1}–${inicio + visibles.length} de ${lista.length} usuarios`
            : "No hay usuarios que coincidan con la búsqueda."
    );
}

function enlazarFiltrosUsuarios() {
    if (!$("#tablaUsuarios").length) return;
    $("#buscar-usuario").on("input", () => {
        paginaUsuarios = 1;
        renderizarUsuarios();
    });
    $("#filtro-rol, #filtro-estado").on("change", () => {
        paginaUsuarios = 1;
        renderizarUsuarios();
    });
    $("#formFiltrosUsuarios").on("submit", (evento) => evento.preventDefault());
    $("#usuariosAnterior").on("click", () => {
        paginaUsuarios -= 1;
        renderizarUsuarios();
    });
    $("#usuariosSiguiente").on("click", () => {
        paginaUsuarios += 1;
        renderizarUsuarios();
    });
}

async function cargarUsuarios() {
    const $tabla = $("#tablaUsuarios");
    if (!$tabla.length) return;
    const primeraCarga = usuariosCargados.length === 0;
    if (primeraCarga) mostrarMensaje("usuariosMensaje", "Cargando usuarios…", "info");
    try {
        usuariosCargados = await peticion("/users/");
        if (primeraCarga) limpiarMensaje("usuariosMensaje");
        renderizarUsuarios();
    } catch (error) {
        mostrarMensaje("usuariosMensaje", error.message, "error");
    }
}

async function cambiarRol(id, rol) {
    try {
        const usuario = await peticionJson(`/users/${id}/role`, "PUT", { role: rol });
        mostrarMensaje("usuariosMensaje", `Rol de ${usuario.username} cambiado a ${ETIQUETAS_ROL[usuario.role]}.`, "ok");
        cargarUsuarios();
    } catch (error) {
        mostrarMensaje("usuariosMensaje", error.message, "error");
    }
}

async function cambiarEstado(id, activo, resultado) {
    try {
        const usuario = await peticionJson(`/users/${id}/active`, "PUT", { is_active: activo });
        mostrarMensaje("usuariosMensaje", `La cuenta de ${usuario.username} quedó ${resultado || (usuario.is_active ? "activa" : "desactivada")}.`, "ok");
        cargarUsuarios();
    } catch (error) {
        mostrarMensaje("usuariosMensaje", error.message, "error");
    }
}

function aplicarPerfil(usuario) {
    const etiqueta = ETIQUETAS_ROL[usuario.role] || usuario.role;

    $(".usuario-actual strong").text(usuario.username);
    $(".usuario-actual small").text(etiqueta);
    $(".topbar__perfil .badge")
        .text(etiqueta)
        .attr("class", `badge ${COLOR_ROL[usuario.role] || "badge--gris"}`);
    $(".barra-movil .avatar, .usuario-actual .avatar, .topbar__perfil .avatar").text(iniciales(usuario.username));
    $("#vistaComo").text(`Vista como: ${etiqueta}`);

    Object.entries(PERMISOS_PAGINA).forEach(([pagina, roles]) => {
        if (roles.includes(usuario.role)) return;
        $(`a[href="${pagina}"]`).each(function () {
            const $item = $(this).closest("li");
            ($item.length ? $item : $(this)).prop("hidden", true);
        });
    });

    $("[data-roles]").each(function () {
        $(this).prop("hidden", !String($(this).data("roles")).split(" ").includes(usuario.role));
    });
}

function mostrarAccesoDenegado(usuario) {
    const etiqueta = ETIQUETAS_ROL[usuario.role] || usuario.role;
    const $contenido = $(".contenido");
    if (!$contenido.length) {
        window.location.href = "galeria.html";
        return;
    }
    const $titulo = crearElemento("h1", "", "Acceso denegado").css({ color: "#B91C1C", "margin-bottom": "12px" });
    const $texto = crearElemento("p", "", `Tu rol (${etiqueta}) no tiene permiso para abrir esta página.`).css("margin-bottom", "24px");
    const $volver = crearElemento("a", "btn btn--primario", "Volver a la galería").attr("href", "galeria.html");
    const $aviso = crearElemento("section", "panel")
        .attr("role", "alert")
        .css({ "max-width": "560px", margin: "48px auto", "text-align": "center" })
        .append($titulo, $texto, $volver);
    $contenido.empty().append($aviso);
    $(".breadcrumb li").last().text("Acceso denegado");
}

async function verificarSesion() {
    const pagina = paginaActual();
    if (PAGINAS_PUBLICAS.includes(pagina)) return null;

    if (!obtenerToken()) {
        window.location.href = urlLogin();
        return null;
    }

    const usuario = await peticion("/me");
    almacenSesion().setItem("usuario", usuario.username);
    almacenSesion().setItem("rol", usuario.role);

    const permitidos = PERMISOS_PAGINA[pagina];
    if (permitidos && !permitidos.includes(usuario.role)) {
        aplicarPerfil(usuario);
        mostrarAccesoDenegado(usuario);
        return null;
    }

    aplicarPerfil(usuario);
    return usuario;
}

function enlazarEventosGenerales() {
    $("#formLogin").on("submit", iniciarSesion);
    if ($("#formLogin").length && new URLSearchParams(window.location.search).get("motivo") === "expirada") {
        mostrarMensaje("loginMensaje", "Tu sesión expiró o no es válida. Inicia sesión de nuevo.", "error");
    }
    $("#formRegistro").on("submit", registrarUsuario);
    $("#formImagen").on("submit", registrarImagen);
    $("#archivo").on("change", mostrarArchivoElegido);
    habilitarArrastrarArchivo();

    const $descripcion = $("#descripcion");
    const $contador = $(".campo__contador");
    if ($descripcion.length && $contador.length) {
        $descripcion.on("input", () => { $contador.text(`${$descripcion.val().length} / 300 caracteres`); });
    }

    $(".campo__accion").on("click", function () {
        const $boton = $(this);
        const $entrada = $boton.siblings("input");
        const visible = $entrada.attr("type") === "text";
        $entrada.attr("type", visible ? "password" : "text");
        $boton.text(visible ? "Mostrar" : "Ocultar").attr("aria-pressed", String(!visible));
    });

    $("#olvidoClave").on("click", (evento) => {
        evento.preventDefault();
        mostrarMensaje("loginMensaje", "La recuperación automática no está habilitada. Solicita el restablecimiento de tu contraseña al administrador.", "error");
    });

    $("#quitarArchivo").on("click", () => {
        $("#archivo").val("");
        mostrarArchivoElegido();
    });

    $('a[href="index.html"].nav__link').on("click", (evento) => {
        evento.preventDefault();
        cerrarSesion();
    });
}

$(async function () {
    enlazarEventosGenerales();
    enlazarFiltros();
    enlazarFiltrosUsuarios();

    if ($("#rejilla").length && obtenerToken()) mostrarMensaje("galeriaMensaje", "Cargando imágenes…", "info");
    if ($("#detTitulo").length && obtenerToken()) $("#detTitulo").text("Cargando…");

    let usuario = null;
    try {
        usuario = await verificarSesion();
    } catch (error) {
        console.error(error);
        const destino = ["galeriaMensaje", "detalleMensaje", "subidaMensaje", "usuariosMensaje"].find((id) => $(`#${id}`).length);
        if (destino) mostrarMensaje(destino, error.message, "error");
        return;
    }
    if (!usuario) return;

    cargarGaleriaEnPantalla();
    cargarDetalle();
    prepararEdicion();
    if (usuario.role === "administrador") cargarUsuarios();
});
