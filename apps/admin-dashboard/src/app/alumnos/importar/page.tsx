"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
} from "react";
import Link from "next/link";
import {
  Upload,
  Plus,
  Trash2,
  Save,
  FileText,
  ArrowRight,
  ArrowLeft,
  Check,
  ChevronRight,
} from "lucide-react";

import {
  crearAlumno,
  crearEscuela,
  crearGrupo,
  generarObligacionesLote,
  importarAlumnos,
  previewImportarAlumnos,
  listarGrupos,
  listarEscuelas,
} from "@/lib/api";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

type AlumnoNuevo = {
  nombre: string;
  apellido: string;
  telefono_tutor: string | null;
  grupo_id: string;
};

type Paso = "archivo" | "mapeo" | "revisar";

export default function ImportarAlumnosPage() {
  const [escuelas, setEscuelas] = useState<Array<{ id: string; nombre: string }>>(
    []
  );
  const [grupos, setGrupos] = useState<Array<{ id: string; nombre: string; ciclo: string }>>(
    []
  );
  const [selectedEscuelaId, setSelectedEscuelaId] = useState<string | null>(null);
  const [selectedGrupoId, setSelectedGrupoId] = useState<string | null>(null);
  const [alumnosPendientes, setAlumnosPendientes] = useState<AlumnoNuevo[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [dropActive, setDropActive] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [mostrarCrearObligaciones, setMostrarCrearObligaciones] = useState(false);
  const [obligacionesCreadas, setObligacionesCreadas] = useState<any>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Paso actual del flujo
  const [paso, setPaso] = useState<Paso>("archivo");

  // Archivo seleccionado y datos de preview
  const [archivoSeleccionado, setArchivoSeleccionado] = useState<File | null>(null);
  const [columnasDetectadas, setColumnasDetectadas] = useState<string[]>([]);
  const [previewFilas, setPreviewFilas] = useState<any[][]>([]);
  const [totalFilasArchivo, setTotalFilasArchivo] = useState(0);

  // Mapeo: campo del sistema -> nombre de columna en el archivo
  const [mapeoColumnas, setMapeoColumnas] = useState<{
    nombre: string;
    apellido: string;
    telefono_tutor: string;
  }>({
    nombre: "",
    apellido: "",
    telefono_tutor: "",
  });

  // Alumnos detectados después del mapeo
  const [alumnosDetectados, setAlumnosDetectados] = useState<AlumnoNuevo[]>([]);

  // Formulario manual
  const [manualForm, setManualForm] = useState({
    nombre: "",
    apellido: "",
    telefono_tutor: "",
  });

  // Formulario crear escuela
  const [showCrearEscuela, setShowCrearEscuela] = useState(false);
  const [nuevaEscuela, setNuevaEscuela] = useState({
    nombre: "",
    pey_api_key: "",
    pey_webhook_secret: "",
  });

  // Formulario crear grupo
  const [showCrearGrupo, setShowCrearGrupo] = useState(false);
  const [nuevoGrupo, setNuevoGrupo] = useState({
    nombre: "",
    ciclo: "2026-2027",
  });

  const loadEscuelas = useCallback(async () => {
    try {
      const datos = await listarEscuelas();
      setEscuelas(
        datos.map((e: any) => ({ id: e.id, nombre: e.name || e.nombre }))
      );
      if (datos.length > 0 && !selectedEscuelaId) {
        setSelectedEscuelaId(datos[0].id);
      }
    } catch (err) {
      setError("No se pudo cargar la lista de escuelas.");
    }
  }, [selectedEscuelaId]);

  const loadGrupos = useCallback(async () => {
    if (!selectedEscuelaId) return;
    try {
      const datos = await listarGrupos();
      const gruposEscuela = (datos as any[]).filter(
        (g: any) => g.escuelaId === selectedEscuelaId
      );
      setGrupos(
        gruposEscuela.map((g: any) => ({
          id: g.id,
          nombre: g.name || g.nombre,
          ciclo: g.ciclo,
        }))
      );
      if (gruposEscuela.length > 0 && !selectedGrupoId) {
        setSelectedGrupoId(gruposEscuela[0].id);
      }
    } catch (err) {
      setError("No se pudo cargar la lista de grupos.");
    }
  }, [selectedEscuelaId]);

  useEffect(() => {
    loadEscuelas();
  }, [loadEscuelas]);

  useEffect(() => {
    loadGrupos();
  }, [loadGrupos]);

  // ---- Drag & Drop ----

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setDropActive(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    setDropActive(false);
  };

  const handleDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    setDropActive(false);
    const file = e.dataTransfer.files[0];
    if (file) manejarArchivo(file);
  };

  const handleFileSelect = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) manejarArchivo(file);
  };

  const manejarArchivo = async (file: File) => {
    const extension = file.name.split(".").pop()?.toLowerCase();
    if (extension !== "csv" && extension !== "xlsx" && extension !== "xls") {
      setError(
        `El archivo "${file.name}" no es compatible. Solo se aceptan archivos .csv y .xlsx (Excel).`
      );
      return;
    }

    if (!selectedEscuelaId || !selectedGrupoId) {
      setError("Selecciona una escuela y un grupo antes de subir el archivo.");
      return;
    }

    setArchivoSeleccionado(file);
    setLoading(true);
    setError(null);

    try {
      const preview = await previewImportarAlumnos(
        selectedEscuelaId,
        selectedGrupoId,
        file
      );

      setColumnasDetectadas(preview.columnas || []);
      setPreviewFilas(preview.preview || []);
      setTotalFilasArchivo(preview.total_filas || 0);

      // Inicializar mapeo con valores por defecto si existen columnas coincidentes
      const columnas = preview.columnas || [];
      const inicial: {
        nombre: string;
        apellido: string;
        telefono_tutor: string;
      } = {
        nombre: "",
        apellido: "",
        telefono_tutor: "",
      };

      const colNombre = columnas.find((c: string) => c.toLowerCase().includes("nombre"));
      const colApellido = columnas.find((c: string) => c.toLowerCase().includes("apell"));
      const colTelefono = columnas.find(
        (c: string) =>
          c.toLowerCase().includes("telefono") ||
          c.toLowerCase().includes("tel") ||
          c.toLowerCase().includes("celular") ||
          c.toLowerCase().includes("whatsapp")
      );

      if (colNombre) inicial.nombre = colNombre;
      if (colApellido) inicial.apellido = colApellido;
      if (colTelefono) inicial.telefono_tutor = colTelefono;

      setMapeoColumnas(inicial);
      setPaso("mapeo");
    } catch (err: any) {
      setError(err.message || "No se pudo leer el archivo. Intenta de nuevo.");
    } finally {
      setLoading(false);
    }
  };

  // ---- Procesar con mapeo ----

  const procesarConMapeo = async () => {
    if (!archivoSeleccionado) return;

    setLoading(true);
    setError(null);

    try {
      const resultado = await importarAlumnos(
        selectedEscuelaId!,
        selectedGrupoId!,
        archivoSeleccionado,
        mapeoColumnas
      );

      const nuevos: AlumnoNuevo[] = (resultado.alumnos || []).map(
        (a: any) => ({
          nombre: a.nombre,
          apellido: a.apellido,
          telefono_tutor: a.telefono_tutor || null,
          grupo_id: a.grupo_id || selectedGrupoId!,
        })
      );

      setAlumnosDetectados(nuevos);
      setPaso("revisar");

      if (resultado.total === 0) {
        setNotice(
          "No se detectaron alumnos válidos. Revisa que las columnas de nombre y apellido estén mapeadas correctamente."
        );
      } else {
        const omitidos =
          (resultado.filas_omitidas_sin_nombre || 0) +
          (resultado.filas_omitidas_sin_apellido || 0);
        setNotice(
          `✅ ${resultado.total} alumno(s) detectado(s).${omitidos > 0 ? ` ${omitidos} fila(s) omitida(s) por falta de nombre o apellido.` : ""} Revisa la lista y haz clic en "Crear todos los alumnos" para guardarlos.`
        );
      }
    } catch (err: any) {
      setError(err.message || "No se pudo procesar el archivo. Intenta de nuevo.");
    } finally {
      setLoading(false);
    }
  };

  // ---- Volver atrás ----

  const volverAPasoAnterior = () => {
    if (paso === "mapeo") {
      setPaso("archivo");
      setArchivoSeleccionado(null);
      setColumnasDetectadas([]);
      setPreviewFilas([]);
      setTotalFilasArchivo(0);
    } else if (paso === "revisar") {
      setPaso("mapeo");
    }
  };

  // ---- Crear escuela ----

  const crearEscuelaManual = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!nuevaEscuela.nombre || !nuevaEscuela.pey_api_key || !nuevaEscuela.pey_webhook_secret) {
      setError("Nombre, llave de cobros y llave de notificaciones son obligatorios.");
      return;
    }
    try {
      const creada = await crearEscuela({
        nombre: nuevaEscuela.nombre,
        pey_api_key: nuevaEscuela.pey_api_key,
        pey_webhook_secret: nuevaEscuela.pey_webhook_secret,
      });
      setEscuelas((prev) => [...prev, { id: creada.id, nombre: creada.name || creada.nombre }]);
      setSelectedEscuelaId(creada.id);
      setSelectedGrupoId(null);
      setShowCrearEscuela(false);
      setNuevaEscuela({ nombre: "", pey_api_key: "", pey_webhook_secret: "" });
      setNotice(`✅ Escuela "${creada.nombre}" creada. Ahora crea un grupo para ella.`);
    } catch (err: any) {
      setError(err.message || "No se pudo crear la escuela.");
    }
  };

  // ---- Crear grupo ----

  const crearGrupoManual = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedEscuelaId) {
      setError("Selecciona una escuela antes de crear un grupo.");
      return;
    }
    if (!nuevoGrupo.nombre) {
      setError("El nombre del grupo es obligatorio.");
      return;
    }
    try {
      const creado = await crearGrupo({
        escuela_id: selectedEscuelaId,
        nombre: nuevoGrupo.nombre,
        ciclo: nuevoGrupo.ciclo || "2026-2027",
      });
      setGrupos((prev) => [...prev, { id: creado.id, nombre: creado.name, ciclo: creado.ciclo }]);
      setSelectedGrupoId(creado.id);
      setShowCrearGrupo(false);
      setNuevoGrupo({ nombre: "", ciclo: "2026-2027" });
      setNotice(`✅ Grupo "${creado.nombre}" creado.`);
    } catch (err: any) {
      setError(err.message || "No se pudo crear el grupo.");
    }
  };

  // ---- Formulario manual ----

  const agregarManual = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedGrupoId) {
      setError("Selecciona un grupo antes de agregar un alumno.");
      return;
    }
    if (!manualForm.nombre || !manualForm.apellido) {
      setError("Nombre y apellido son obligatorios.");
      return;
    }

    setAlumnosPendientes((prev) => [
      ...prev,
      {
        nombre: manualForm.nombre,
        apellido: manualForm.apellido,
        telefono_tutor: manualForm.telefono_tutor || null,
        grupo_id: selectedGrupoId,
      },
    ]);
    setManualForm({ nombre: "", apellido: "", telefono_tutor: "" });
    setError(null);
    setNotice("Alumno agregado a la lista de importación.");
  };

  const quitarAlumno = (index: number) => {
    setAlumnosPendientes((prev) => prev.filter((_, i) => i !== index));
  };

  const quitarAlumnoDetectado = (index: number) => {
    setAlumnosDetectados((prev) => prev.filter((_, i) => i !== index));
  };

  // ---- Guardar todos ----

  const guardarTodos = async () => {
    const todos = [...alumnosPendientes, ...alumnosDetectados];
    if (todos.length === 0) {
      setError("No hay alumnos para guardar.");
      return;
    }
    if (!selectedEscuelaId || !selectedGrupoId) {
      setError("Selecciona escuela y grupo antes de guardar.");
      return;
    }

    setSaving(true);
    setError(null);
    let exitosos = 0;
    let fallidos = 0;

    for (const a of todos) {
      try {
        await crearAlumno({
          escuela_id: selectedEscuelaId,
          grupo_id: a.grupo_id || selectedGrupoId,
          nombre: a.nombre,
          apellido: a.apellido,
          telefono_tutor: a.telefono_tutor || undefined,
        });
        exitosos++;
      } catch (err: any) {
        fallidos++;
        console.error(err);
      }
    }

    setAlumnosPendientes([]);
    setAlumnosDetectados([]);
    setSaving(false);
    setPaso("archivo");
    setArchivoSeleccionado(null);
    setColumnasDetectadas([]);
    setPreviewFilas([]);
    setTotalFilasArchivo(0);
    setMapeoColumnas({ nombre: "", apellido: "", telefono_tutor: "" });

    if (fallidos === 0) {
      setNotice(`✅ ${exitosos} alumno(s) creado(s) correctamente.`);
      setMostrarCrearObligaciones(true);
    } else {
      setNotice(
        `⚠️ ${exitosos} creado(s), ${fallidos} falló(ron). Revisa la consola.`
      );
      if (exitosos > 0) {
        setMostrarCrearObligaciones(true);
      }
    }
  };

  // ---- Crear obligaciones para el grupo ----

  const crearObligacionesParaGrupo = async () => {
    if (!selectedGrupoId) return;

    setLoading(true);
    setError(null);

    try {
      const resultado = await generarObligacionesLote({
        grupo_id: selectedGrupoId,
        concepto: "Colegiatura",
        periodo: "2026-11",
        monto_centavos: 350000,
      });

      setObligacionesCreadas(resultado);
      setMostrarCrearObligaciones(false);
      setNotice(
        `✅ ${resultado.obligaciones_creadas} obligación(es) creada(s) para el grupo "${resultado.grupo_nombre}". Ya aparecen en Cobranza.`
      );
    } catch (err: any) {
      setError(err.message || "No se pudieron crear las obligaciones.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-[-0.035em] text-foreground">
            Importar alumnos
          </h1>
          <p className="text-sm text-muted-foreground">
            Carga alumnos desde un archivo CSV o Excel, o agrégalos uno por uno de forma
            manual. Cada alumno se asigna a un grupo y recibirá su propio QR CoDi.
          </p>
        </div>
        <Button onClick={guardarTodos} disabled={saving || alumnosPendientes.length === 0}>
          <Save className="size-4 mr-2" />
          {saving ? "Guardando…" : "Crear todos los alumnos"}
        </Button>
      </div>

      {error && (
        <div
          className="rounded-lg border border-destructive/50 bg-destructive/10 p-4"
          role="alert"
        >
          <div className="flex items-start gap-3">
            <FileText className="size-5 shrink-0 text-destructive" />
            <div className="min-w-0 flex-1">
              <h3 className="text-sm font-semibold text-destructive">Error</h3>
              <p className="mt-1 text-xs text-destructive/80">{error}</p>
            </div>
          </div>
        </div>
      )}

      {notice && (
        <div className="rounded-lg border border-info/15 bg-info-soft p-4">
          <div className="flex items-start gap-3">
            <FileText className="size-5 shrink-0 text-info" />
            <div className="min-w-0 flex-1">
              <p className="text-sm text-info">{notice}</p>
            </div>
          </div>
        </div>
      )}

      {/* Banner: crear obligaciones después de importar */}
      {mostrarCrearObligaciones && selectedGrupoId && (
        <Card className="mt-4 border border-success/20 bg-success-soft/50">
          <CardHeader className="flex flex-row items-center justify-between gap-4">
            <CardTitle className="text-success">Crear obligaciones de colegiatura</CardTitle>
            <Button
              size="sm"
              variant="outline"
              onClick={() => setMostrarCrearObligaciones(false)}
            >
              Después
            </Button>
          </CardHeader>
          <CardContent>
            <p className="text-sm text-foreground mb-3">
              Los alumnos se guardaron correctamente. Ahora crea las obligaciones de
              colegiatura para este grupo para que aparezcan en Cobranza con su estado de pago.
            </p>
            <div className="flex gap-2">
              <Button
                onClick={crearObligacionesParaGrupo}
                disabled={loading}
                className="flex-1 bg-success text-success-foreground hover:bg-success/90"
              >
                {loading ? "Creando…" : "Crear obligaciones para este grupo"}
              </Button>
              <Button
                variant="outline"
                onClick={() => setMostrarCrearObligaciones(false)}
              >
                Omitir por ahora
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Resultado: obligaciones creadas */}
      {obligacionesCreadas && (
        <Card className="mt-4 border border-success bg-success-soft/50">
          <CardHeader className="flex flex-row items-center justify-between gap-4">
            <CardTitle className="text-success">Obligaciones creadas</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="grid gap-2 sm:grid-cols-4 text-xs">
              <div>
                <p className="text-muted-foreground">Grupo</p>
                <p className="font-medium">{obligacionesCreadas.grupo_nombre}</p>
              </div>
              <div>
                <p className="text-muted-foreground">Ciclo</p>
                <p className="font-medium">{obligacionesCreadas.ciclo}</p>
              </div>
              <div>
                <p className="text-muted-foreground">Alumnos</p>
                <p className="font-medium">{obligacionesCreadas.total_alumnos}</p>
              </div>
              <div>
                <p className="text-muted-foreground">Obligaciones</p>
                <p className="font-medium text-success">{obligacionesCreadas.obligaciones_creadas}</p>
              </div>
            </div>
            {obligacionesCreadas.ya_existentes > 0 && (
              <p className="text-xs text-muted-foreground">
                {obligacionesCreadas.ya_existentes} alumno(s) ya tenían obligación pendiente en este periodo.
              </p>
            )}
            <Button
              asChild
              size="sm"
              variant="outline"
              className="w-auto"
            >
              <Link href={`/cobranza?schoolId=${selectedEscuelaId}`}>
                Ir a Cobranza
              </Link>
            </Button>
          </CardContent>
        </Card>
      )}

      {/* Paso del flujo */}
      {paso === "archivo" && (
        <>
          {/* Selección de escuela y grupo */}
          <Card>
            <CardHeader>
              <CardTitle>Asignación</CardTitle>
              <CardDescription>
                Selecciona la escuela y el grupo donde se crearán los alumnos.
                Si no existen, créalos aquí mismo.
              </CardDescription>
            </CardHeader>
            <CardContent className="grid gap-4 sm:grid-cols-2">
              {/* Escuela */}
              <div className="space-y-2">
                <label className="text-xs font-semibold text-muted-foreground">
                  Escuela
                </label>
                {escuelas.length === 0 ? (
                  <div className="space-y-2">
                    <p className="text-xs text-muted-foreground">
                      No hay escuelas registradas. Crea una primera.
                    </p>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => setShowCrearEscuela(true)}
                    >
                      <Plus className="size-3 mr-1" />
                      Crear escuela
                    </Button>
                  </div>
                ) : (
                  <select
                    value={selectedEscuelaId ?? ""}
                    onChange={(e) => {
                      setSelectedEscuelaId(e.target.value);
                      setSelectedGrupoId(null);
                    }}
                    disabled={escuelas.length === 0}
                    className="flex h-10 w-full rounded-md border border-border-strong bg-surface px-3 py-2 text-sm shadow-sm transition-colors focus-visible:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/25 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {escuelas.map((e) => (
                      <option key={e.id} value={e.id}>
                        {e.nombre}
                      </option>
                    ))}
                  </select>
                )}
              </div>

              {/* Grupo */}
              <div className="space-y-2">
                <label className="text-xs font-semibold text-muted-foreground">
                  Grupo
                </label>
                {!selectedEscuelaId ? (
                  <div className="space-y-2">
                    <p className="text-xs text-muted-foreground">
                      Selecciona una escuela primero.
                    </p>
                  </div>
                ) : grupos.length === 0 ? (
                  <div className="space-y-2">
                    <p className="text-xs text-muted-foreground">
                      No hay grupos para esta escuela. Crea uno.
                    </p>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => setShowCrearGrupo(true)}
                    >
                      <Plus className="size-3 mr-1" />
                      Crear grupo
                    </Button>
                  </div>
                ) : (
                  <select
                    value={selectedGrupoId ?? ""}
                    onChange={(e) => setSelectedGrupoId(e.target.value)}
                    disabled={grupos.length === 0 || !selectedEscuelaId}
                    className="flex h-10 w-full rounded-md border border-border-strong bg-surface px-3 py-2 text-sm shadow-sm transition-colors focus-visible:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/25 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {grupos.map((g) => (
                      <option key={g.id} value={g.id}>
                        {g.nombre} · {g.ciclo}
                      </option>
                    ))}
                  </select>
                )}
              </div>
            </CardContent>

            {/* Formulario crear escuela */}
            {showCrearEscuela && (
              <Card className="mt-4">
                <CardHeader>
                  <CardTitle>Crear escuela</CardTitle>
                </CardHeader>
                <CardContent>
                  <form onSubmit={crearEscuelaManual} className="space-y-4">
                    <div className="space-y-2">
                      <label className="text-xs font-semibold text-muted-foreground">
                        Nombre de la escuela
                      </label>
                      <Input
                        value={nuevaEscuela.nombre}
                        onChange={(e) =>
                          setNuevaEscuela({
                            ...nuevaEscuela,
                            nombre: e.target.value,
                          })
                        }
                        placeholder="Colegio Benito Juárez"
                        required
                      />
                    </div>
                    <div className="space-y-2">
                      <label className="text-xs font-semibold text-muted-foreground">
                        Llave de cobros Pey
                      </label>
                      <Input
                        value={nuevaEscuela.pey_api_key}
                        onChange={(e) =>
                          setNuevaEscuela({
                            ...nuevaEscuela,
                            pey_api_key: e.target.value,
                          })
                        }
                        placeholder="Llave que te dio Pey para cobrar"
                        required
                      />
                    </div>
                    <div className="space-y-2">
                      <label className="text-xs font-semibold text-muted-foreground">
                        Llave de notificaciones Pey
                      </label>
                      <Input
                        value={nuevaEscuela.pey_webhook_secret}
                        onChange={(e) =>
                          setNuevaEscuela({
                            ...nuevaEscuela,
                            pey_webhook_secret: e.target.value,
                          })
                        }
                        placeholder="Llave que te dio Pey para recibir avisos de pago"
                        required
                      />
                    </div>
                    <div className="flex gap-2">
                      <Button
                        type="submit"
                        disabled={
                          !nuevaEscuela.nombre ||
                          !nuevaEscuela.pey_api_key ||
                          !nuevaEscuela.pey_webhook_secret
                        }
                      >
                        Crear escuela
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        onClick={() => setShowCrearEscuela(false)}
                      >
                        Cancelar
                      </Button>
                    </div>
                  </form>
                </CardContent>
              </Card>
            )}

            {/* Formulario crear grupo */}
            {showCrearGrupo && selectedEscuelaId && (
              <Card className="mt-4">
                <CardHeader>
                  <CardTitle>Crear grupo</CardTitle>
                </CardHeader>
                <CardContent>
                  <form onSubmit={crearGrupoManual} className="space-y-4">
                    <div className="space-y-2">
                      <label className="text-xs font-semibold text-muted-foreground">
                        Nombre del grupo
                      </label>
                      <Input
                        value={nuevoGrupo.nombre}
                        onChange={(e) =>
                          setNuevoGrupo({ ...nuevoGrupo, nombre: e.target.value })
                        }
                        placeholder="3ro A"
                        required
                      />
                    </div>
                    <div className="space-y-2">
                      <label className="text-xs font-semibold text-muted-foreground">
                        Ciclo escolar
                      </label>
                      <Input
                        value={nuevoGrupo.ciclo}
                        onChange={(e) =>
                          setNuevoGrupo({ ...nuevoGrupo, ciclo: e.target.value })
                        }
                        placeholder="2026-2027"
                      />
                    </div>
                    <div className="flex gap-2">
                      <Button type="submit" disabled={!nuevoGrupo.nombre}>
                        Crear grupo
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        onClick={() => setShowCrearGrupo(false)}
                      >
                        Cancelar
                      </Button>
                    </div>
                  </form>
                </CardContent>
              </Card>
            )}
          </Card>

          {/* Zona de archivo */}
          <Card>
            <CardHeader>
              <CardTitle>Desde archivo (CSV o Excel)</CardTitle>
              <CardDescription>
                Arrastra un archivo CSV o Excel, o haz clic para seleccionarlo.
                La app detectará las columnas automáticamente.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div
                onClick={() => fileInputRef.current?.click()}
                onDragOver={handleDragOver}
                onDragLeave={handleDragLeave}
                onDrop={handleDrop}
                className={cn(
                  "border-2 border-dashed rounded-lg p-8 text-center transition-colors cursor-pointer",
                  dropActive
                    ? "border-primary bg-primary/5"
                    : "border-border-strong hover:border-primary/50"
                )}
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".csv, .xlsx, .xls"
                  onChange={handleFileSelect}
                  className="sr-only"
                />
                <Upload className="size-6 mx-auto mb-2 text-muted-foreground" />
                <p className="text-sm font-medium text-foreground">
                  {dropActive ? "Suelta el archivo aquí" : "Arrastra un CSV o Excel o haz clic"}
                </p>
                <p className="text-xs text-muted-foreground mt-1">
                  Columnas esperadas: nombre, apellido, telefono_tutor (opcional)
                </p>
              </div>
            </CardContent>
          </Card>

          {/* Formulario manual */}
          <Card>
            <CardHeader>
              <CardTitle>Alumno individual (manual)</CardTitle>
              <CardDescription>
                Agrega un alumno uno por uno.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={agregarManual} className="space-y-4">
                <div className="grid gap-4 sm:grid-cols-3">
                  <div className="space-y-2">
                    <label className="text-xs font-semibold text-muted-foreground">
                      Nombre
                    </label>
                    <Input
                      value={manualForm.nombre}
                      onChange={(e) =>
                        setManualForm({ ...manualForm, nombre: e.target.value })
                      }
                      placeholder="Juan"
                      required
                    />
                  </div>
                  <div className="space-y-2">
                    <label className="text-xs font-semibold text-muted-foreground">
                      Apellido
                    </label>
                    <Input
                      value={manualForm.apellido}
                      onChange={(e) =>
                        setManualForm({ ...manualForm, apellido: e.target.value })
                      }
                      placeholder="Pérez"
                      required
                    />
                  </div>
                  <div className="space-y-2">
                    <label className="text-xs font-semibold text-muted-foreground">
                      WhatsApp del tutor
                    </label>
                    <Input
                      value={manualForm.telefono_tutor}
                      onChange={(e) =>
                        setManualForm({
                          ...manualForm,
                          telefono_tutor: e.target.value,
                        })
                      }
                      placeholder="55 1234 5678"
                    />
                  </div>
                </div>
                <Button type="submit">
                  <Plus className="size-4 mr-2" />
                  Agregar a la lista
                </Button>
              </form>
            </CardContent>
          </Card>
        </>
      )}

      {/* Paso 2: Mapeo de columnas */}
      {paso === "mapeo" && (
        <div className="max-w-2xl mx-auto">
          <div className="flex items-center gap-2 mb-6">
            <Button
              variant="outline"
              size="sm"
              onClick={volverAPasoAnterior}
              className="flex items-center gap-1"
            >
              <ArrowLeft className="size-4" />
              Volver
            </Button>
            <h2 className="text-lg font-semibold text-foreground">Mapear columnas</h2>
          </div>

          <Card>
            <CardHeader>
              <CardTitle>Asigna cada columna de tu archivo</CardTitle>
              <CardDescription>
                Indica qué columna de tu archivo corresponde a cada campo. El
                sistema usará esto para leer los alumnos correctamente.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-3">
                <label className="text-xs font-semibold text-muted-foreground">
                  Archivo:{" "}
                  <span className="font-mono text-xs text-foreground">
                    {archivoSeleccionado?.name}
                  </span>{" "}
                  <Badge tone="neutral">{totalFilasArchivo} fila(s)</Badge>
                </label>
              </div>

              {/* Campo nombre */}
              <div className="space-y-2">
                <label className="text-xs font-semibold text-muted-foreground">
                  Nombre del alumno
                </label>
                <select
                  value={mapeoColumnas.nombre}
                  onChange={(e) =>
                    setMapeoColumnas({ ...mapeoColumnas, nombre: e.target.value })
                  }
                  className="flex h-10 w-full rounded-md border border-border-strong bg-surface px-3 py-2 text-sm shadow-sm focus-visible:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/25"
                >
                  <option value="">— No asignar —</option>
                  {columnasDetectadas.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
                <p className="text-[10px] text-muted-foreground">
                  Campo obligatorio para crear el alumno.
                </p>
              </div>

              {/* Campo apellido */}
              <div className="space-y-2">
                <label className="text-xs font-semibold text-muted-foreground">
                  Apellido del alumno
                </label>
                <select
                  value={mapeoColumnas.apellido}
                  onChange={(e) =>
                    setMapeoColumnas({ ...mapeoColumnas, apellido: e.target.value })
                  }
                  className="flex h-10 w-full rounded-md border border-border-strong bg-surface px-3 py-2 text-sm shadow-sm focus-visible:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/25"
                >
                  <option value="">— No asignar —</option>
                  {columnasDetectadas.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
                <p className="text-[10px] text-muted-foreground">
                  Campo obligatorio para crear el alumno.
                </p>
              </div>

              {/* Campo telefono */}
              <div className="space-y-2">
                <label className="text-xs font-semibold text-muted-foreground">
                  Teléfono del tutor (opcional)
                </label>
                <select
                  value={mapeoColumnas.telefono_tutor}
                  onChange={(e) =>
                    setMapeoColumnas({
                      ...mapeoColumnas,
                      telefono_tutor: e.target.value,
                    })
                  }
                  className="flex h-10 w-full rounded-md border border-border-strong bg-surface px-3 py-2 text-sm shadow-sm focus-visible:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/25"
                >
                  <option value="">— No asignar —</option>
                  {columnasDetectadas.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
                <p className="text-[10px] text-muted-foreground">
                  Si no hay columna de teléfono, se dejará vacío.
                </p>
              </div>

              {/* Vista previa */}
              <div className="border-t pt-4">
                <p className="text-xs font-semibold text-muted-foreground mb-2">
                  Vista previa (primeras filas):
                </p>
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        {columnasDetectadas.map((c) => (
                          <TableHead key={c} className="text-xs">
                            {c}
                          </TableHead>
                        ))}
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {previewFilas.map((fila, i) => (
                        <TableRow key={i}>
                          {fila.map((celda, j) => (
                            <TableCell key={j} className="text-xs text-muted-foreground">
                              {String(celda ?? "").substring(0, 30)}
                            </TableCell>
                          ))}
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              </div>
            </CardContent>
            <CardFooter className="flex justify-between">
              <Button variant="outline" onClick={volverAPasoAnterior}>
                Cambiar archivo
              </Button>
              <Button
                onClick={procesarConMapeo}
                disabled={loading || !mapeoColumnas.nombre || !mapeoColumnas.apellido}
                className="flex items-center gap-2"
              >
                <ChevronRight className="size-4" />
                Continuar con este mapeo
              </Button>
            </CardFooter>
          </Card>
        </div>
      )}

      {/* Paso 3: Revisar alumnos detectados */}
      {paso === "revisar" && (
        <>
          <div className="flex items-center gap-2 mb-6">
            <Button
              variant="outline"
              size="sm"
              onClick={volverAPasoAnterior}
              className="flex items-center gap-1"
            >
              <ArrowLeft className="size-4" />
              Volver al mapeo
            </Button>
            <h2 className="text-lg font-semibold text-foreground">
              Revisar alumnos detectados
            </h2>
          </div>

          <Card>
            <CardHeader>
              <CardTitle>Lista de alumnos detectados</CardTitle>
              <CardDescription>
                {alumnosDetectados.length} alumno(s) listo(s) para crear.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {alumnosDetectados.length === 0 ? (
                <div className="text-center py-8 text-muted-foreground">
                  No se detectaron alumnos válidos. Vuelve atrás y revisa el
                  mapeo de columnas.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>#</TableHead>
                        <TableHead>Nombre</TableHead>
                        <TableHead>Apellido</TableHead>
                        <TableHead className="text-center">WhatsApp tutor</TableHead>
                        <TableHead className="text-center">Grupo</TableHead>
                        <TableHead className="text-right">Acción</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {alumnosDetectados.map((a, i) => {
                        const grupo = grupos.find((g) => g.id === a.grupo_id);
                        return (
                          <TableRow key={i}>
                            <TableCell className="text-muted-foreground font-mono text-xs">
                              {i + 1}
                            </TableCell>
                            <TableCell className="font-medium">{a.nombre}</TableCell>
                            <TableCell>{a.apellido}</TableCell>
                            <TableCell className="text-center text-xs text-muted-foreground">
                              {a.telefono_tutor || "—"}
                            </TableCell>
                            <TableCell className="text-center text-xs text-muted-foreground">
                              {grupo ? `${grupo.nombre} · ${grupo.ciclo}` : "—"}
                            </TableCell>
                            <TableCell className="text-right">
                              <Button
                                size="sm"
                                variant="destructive"
                                onClick={() => quitarAlumnoDetectado(i)}
                              >
                                <Trash2 className="size-3.5" />
                              </Button>
                            </TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Formulario manual adicional */}
          <Card className="mt-4">
            <CardHeader>
              <CardTitle>Agregar alumno individual</CardTitle>
              <CardDescription>
                Agrega más alumnos uno por uno antes de guardar todo.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={agregarManual} className="space-y-4">
                <div className="grid gap-4 sm:grid-cols-3">
                  <div className="space-y-2">
                    <label className="text-xs font-semibold text-muted-foreground">
                      Nombre
                    </label>
                    <Input
                      value={manualForm.nombre}
                      onChange={(e) =>
                        setManualForm({ ...manualForm, nombre: e.target.value })
                      }
                      placeholder="Juan"
                      required
                    />
                  </div>
                  <div className="space-y-2">
                    <label className="text-xs font-semibold text-muted-foreground">
                      Apellido
                    </label>
                    <Input
                      value={manualForm.apellido}
                      onChange={(e) =>
                        setManualForm({ ...manualForm, apellido: e.target.value })
                      }
                      placeholder="Pérez"
                      required
                    />
                  </div>
                  <div className="space-y-2">
                    <label className="text-xs font-semibold text-muted-foreground">
                      WhatsApp del tutor
                    </label>
                    <Input
                      value={manualForm.telefono_tutor}
                      onChange={(e) =>
                        setManualForm({
                          ...manualForm,
                          telefono_tutor: e.target.value,
                        })
                      }
                      placeholder="55 1234 5678"
                    />
                  </div>
                </div>
                <Button type="submit">
                  <Plus className="size-4 mr-2" />
                  Agregar a la lista
                </Button>
              </form>
            </CardContent>
          </Card>

          {/* Lista combinada pendiente */}
          {alumnosPendientes.length > 0 && (
            <Card className="mt-4">
              <CardHeader>
                <CardTitle>Lista de importación</CardTitle>
                <CardDescription>
                  {alumnosPendientes.length} alumno(s) adicional(es).
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>#</TableHead>
                        <TableHead>Nombre</TableHead>
                        <TableHead>Apellido</TableHead>
                        <TableHead className="text-center">WhatsApp tutor</TableHead>
                        <TableHead className="text-center">Grupo</TableHead>
                        <TableHead className="text-right">Acción</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {alumnosPendientes.map((a, i) => {
                        const grupo = grupos.find((g) => g.id === a.grupo_id);
                        return (
                          <TableRow key={i}>
                            <TableCell className="text-muted-foreground font-mono text-xs">
                              {i + 1}
                            </TableCell>
                            <TableCell className="font-medium">{a.nombre}</TableCell>
                            <TableCell>{a.apellido}</TableCell>
                            <TableCell className="text-center text-xs text-muted-foreground">
                              {a.telefono_tutor || "—"}
                            </TableCell>
                            <TableCell className="text-center text-xs text-muted-foreground">
                              {grupo ? `${grupo.nombre} · ${grupo.ciclo}` : "—"}
                            </TableCell>
                            <TableCell className="text-right">
                              <Button
                                size="sm"
                                variant="destructive"
                                onClick={() => quitarAlumno(i)}
                              >
                                <Trash2 className="size-3.5" />
                              </Button>
                            </TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                </div>
              </CardContent>
            </Card>
          )}
        </>
      )}
    </div>
  );
}

function cn(...classes: Array<string | boolean | undefined | null>): string {
  return classes.filter(Boolean).join(" ");
}
