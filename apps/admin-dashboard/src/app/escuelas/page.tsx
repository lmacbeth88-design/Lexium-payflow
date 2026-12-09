"use client";

import { useCallback, useEffect, useState } from "react";
import { ArrowRight, Plus, Trash2, Edit3, ShieldAlert } from "lucide-react";

import {
  crearEscuela,
  eliminarEscuela,
  listarEscuelas,
  actualizarEscuela,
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
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";

export default function EscuelasPage() {
  const [escuelas, setEscuelas] = useState<Array<{
    id: string;
    nombre: string;
    pey_bank_account_id: string | null;
    activa: boolean;
    credenciales_configuradas: boolean;
    created_at: string;
    updated_at: string;
  }>>([]);
  const [loading, setLoading] = useState(true);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  // Form state
  const [form, setForm] = useState({
    nombre: "",
    pey_api_key: "",
    pey_webhook_secret: "",
    pey_bank_account_id: "",
    activa: true,
  });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const datos = await listarEscuelas();
      setEscuelas(datos);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const resetForm = () => {
    setForm({
      nombre: "",
      pey_api_key: "",
      pey_webhook_secret: "",
      pey_bank_account_id: "",
      activa: true,
    });
    setEditingId(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      if (editingId) {
        await actualizarEscuela(editingId, {
          nombre: form.nombre,
          pey_api_key: form.pey_api_key || undefined,
          pey_webhook_secret: form.pey_webhook_secret || undefined,
          pey_bank_account_id: form.pey_bank_account_id || undefined,
          activa: form.activa,
        });
      } else {
        await crearEscuela({
          nombre: form.nombre,
          pey_api_key: form.pey_api_key,
          pey_webhook_secret: form.pey_webhook_secret,
          pey_bank_account_id: form.pey_bank_account_id || null,
        });
      }
      setDialogOpen(false);
      resetForm();
      await load();
    } catch (err) {
      console.error(err);
      alert("No se pudo guardar la escuela. Revisa la consola para más detalles.");
    } finally {
      setSaving(false);
    }
  };

  const handleEditar = (escuela: (typeof escuelas)[number]) => {
    setEditingId(escuela.id);
    setForm({
      nombre: escuela.nombre,
      pey_api_key: "",
      pey_webhook_secret: "",
      pey_bank_account_id: escuela.pey_bank_account_id ?? "",
      activa: escuela.activa,
    });
    setDialogOpen(true);
  };

  const handleEliminar = async (id: string, nombre: string) => {
    if (!window.confirm(`¿Eliminar la escuela "${nombre}"? Esta acción no se puede deshacer.`)) {
      return;
    }
    setDeletingId(id);
    try {
      await eliminarEscuela(id);
      await load();
    } catch (err) {
      console.error(err);
      alert("No se pudo eliminar la escuela. Puede que tenga dependencias (grupos, alumnos u obligaciones).");
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-[-0.035em] text-foreground">
            Escuelas
          </h1>
          <p className="text-sm text-muted-foreground">
            Administra las escuelas que usan PayFlow. Cada escuela gestiona sus
            propios cobros CoDi con su propia llave de cobros de Pey.
          </p>
        </div>
        <Button onClick={() => { resetForm(); setDialogOpen(true); }}>
          <Plus className="size-4 mr-2" /> Nueva escuela
        </Button>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Escuelas registradas</CardTitle>
          <CardDescription>
            {escuelas.length} escuela(es) configurada(s).
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Nombre</TableHead>
                  <TableHead className="text-center">Estado</TableHead>
                  <TableHead className="text-center">Credenciales Pey</TableHead>
                  <TableHead className="text-right">Creada</TableHead>
                  <TableHead className="text-right">Acciones</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loading ? (
                  <TableRow>
                    <TableCell colSpan={5} className="text-center py-8 text-muted-foreground">
                      Cargando escuelas…
                    </TableCell>
                  </TableRow>
                ) : escuelas.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={5} className="text-center py-8 text-muted-foreground">
                      No hay escuelas registradas. Haz clic en "Nueva escuela"
                      para dar de alta la primera.
                    </TableCell>
                  </TableRow>
                ) : (
                  escuelas.map((e) => (
                    <TableRow key={e.id}>
                      <TableCell className="font-medium text-foreground">
                        {e.nombre}
                      </TableCell>
                      <TableCell className="text-center">
                        <Badge
                          tone={e.activa ? "success" : "danger"}
                          className="w-20"
                        >
                          {e.activa ? "Activa" : "Inactiva"}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-center">
                        <Badge
                          tone={
                            e.credenciales_configuradas ? "success" : "neutral"
                          }
                          className="w-24"
                        >
                          {e.credenciales_configuradas
                            ? "Configuradas"
                            : "Pendientes"}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right text-xs text-muted-foreground font-mono">
                        {new Date(e.created_at).toLocaleDateString("es-MX")}
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex items-center justify-end gap-2">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => handleEditar(e)}
                            disabled={deletingId !== null}
                          >
                            <Edit3 className="size-3.5" />
                          </Button>
                          <Button
                            size="sm"
                            variant="destructive"
                            onClick={() => handleEliminar(e.id, e.nombre)}
                            disabled={deletingId !== null || e.id === deletingId}
                          >
                            {deletingId === e.id ? (
                              <span className="flex items-center gap-1">
                                <ShieldAlert className="size-3.5 animate-spin" />
                                Eliminando…
                              </span>
                            ) : (
                              <>
                                <Trash2 className="size-3.5" />
                                Eliminar
                              </>
                            )}
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        </CardContent>
        <CardFooter className="border-t border-border">
          <p className="text-xs text-muted-foreground">
            Cada escuela debe tener su propia llave de cobros de Pey. PayFlow no
            concentra pagos de terceros.
          </p>
        </CardFooter>
      </Card>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {editingId ? "Editar escuela" : "Nueva escuela"}
            </DialogTitle>
            <DialogDescription>
              {editingId
                ? "Modifica los datos de la escuela seleccionada."
                : "Ingresa los datos de la escuela que darás de alta en PayFlow."}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <label className="text-xs font-semibold text-muted-foreground">
                  Nombre de la escuela
                </label>
                <Input
                  value={form.nombre}
                  onChange={(e) =>
                    setForm({ ...form, nombre: e.target.value })
                  }
                  placeholder="Ej. Colegio Benito Juárez"
                  required
                />
              </div>
              <div className="space-y-2">
                <label className="text-xs font-semibold text-muted-foreground">
                  Estado
                </label>
                <select
                  value={form.activa ? "true" : "false"}
                  onChange={(e) =>
                    setForm({ ...form, activa: e.target.value === "true" })
                  }
                  className="flex h-10 w-full rounded-md border border-border-strong bg-surface px-3 py-2 text-sm shadow-sm transition-colors placeholder:text-muted-foreground focus-visible:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/25 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <option value="true">Activa</option>
                  <option value="false">Inactiva</option>
                </select>
              </div>
            </div>
            <div className="space-y-2">
              <label className="text-xs font-semibold text-muted-foreground">
                Llave de cobros Pey
              </label>
                <Input
                  value={form.pey_api_key}
                  onChange={(e) =>
                    setForm({ ...form, pey_api_key: e.target.value })
                  }
                  placeholder="Llave que te dio Pey para cobrar"
                />
              <p className="text-[10px] text-muted-foreground">
                Clave que te entrega Pey para crear cobros QR CoDi para esta
                escuela. Obténla de tu cuenta Pey.
              </p>
            </div>
            <div className="space-y-2">
              <label className="text-xs font-semibold text-muted-foreground">
                Llave de notificaciones Pey
              </label>
                <Input
                  value={form.pey_webhook_secret}
                  onChange={(e) =>
                    setForm({ ...form, pey_webhook_secret: e.target.value })
                  }
                  placeholder="Llave que te dio Pey para recibir avisos de pago"
                />
              <p className="text-[10px] text-muted-foreground">
                Clave que usa PayFlow para saber cuándo Pey te avisa que un
                alumno ya pagó.
              </p>
            </div>
            <div className="space-y-2">
              <label className="text-xs font-semibold text-muted-foreground">
                Cuenta bancaria de Pey (opcional)
              </label>
                <Input
                  value={form.pey_bank_account_id}
                  onChange={(e) =>
                    setForm({ ...form, pey_bank_account_id: e.target.value })
                  }
                  placeholder="ID de cuenta bancaria en Pey"
                />
              <p className="text-[10px] text-muted-foreground">
                Identificador de la cuenta bancaria de la escuela en Pey, si
                aplica.
              </p>
            </div>
            <DialogFooter>
              <DialogClose asChild>
                <Button type="button" variant="outline" disabled={saving}>
                  Cancelar
                </Button>
              </DialogClose>
              <Button type="submit" disabled={saving}>
                {saving ? "Guardando…" : editingId ? "Actualizar" : "Crear escuela"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
