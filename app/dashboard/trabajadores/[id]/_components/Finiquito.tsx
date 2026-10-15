"use client";

import { ArrowDownTrayIcon, ArrowPathIcon, DocumentTextIcon, PlusIcon, XMarkIcon } from "@heroicons/react/24/outline";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { format } from "date-fns";
import { causalOptionsOrdenadas } from "@/lib/finiquito/causales";
import { TRIBUTACION_OPCIONES, type TributacionValor } from "@/lib/finiquito/tributacion";
import { calcularTotalFiniquito } from "@/lib/finiquito/totals";

interface FiniquitoItemForm {
    dj1887: boolean;
    tributacion: TributacionValor;
    descripcion: string;
    monto: number;
}

const inputClass =
    "w-full rounded-lg border border-slate-200 text-sm focus:ring-blue-500 focus:border-blue-500";
const labelClass = "block text-xs font-medium text-slate-600 mb-1";

function formatCurrency(value: number): string {
    return new Intl.NumberFormat("es-CL", {
        style: "currency",
        currency: "CLP",
        minimumFractionDigits: 0,
    }).format(value);
}

function todayIso(): string {
    return new Date().toISOString().slice(0, 10);
}

export default function Finiquito({
    worker,
    open,
    onClose,
}: {
    worker: any;
    open: boolean;
    onClose: () => void;
}) {
    const router = useRouter();
    const [generating, setGenerating] = useState(false);
    const [downloadingId, setDownloadingId] = useState<string | null>(null);

    const inicioContratoDefault = worker?.fechaIngreso
        ? new Date(worker.fechaIngreso).toISOString().slice(0, 10)
        : todayIso();

    const [formData, setFormData] = useState({
        fuente: 20,
        fecha: todayIso(),
        inicioContrato: inicioContratoDefault,
        finContrato: todayIso(),
        lugarPrestacion: "",
        informacionPagos: "",
        formaPago: "Transferencia bancaria",
        tipoCuenta: "",
        numeroCuenta: "",
        banco: "",
        justificacionCausal: "",
        informacionAdicional: "",
        retencionJudicial: "",
        representanteLegal: worker?.company?.legalRep ?? "",
    });
    const [causal, setCausal] = useState(causalOptionsOrdenadas()[0]);
    const [items, setItems] = useState<FiniquitoItemForm[]>([
        { dj1887: false, tributacion: "NO_TRIBUTABLE", descripcion: "", monto: 0 },
    ]);
    const [footer, setFooter] = useState({
        numeroChequeCuotas: "",
        cantidadLiquidaciones: "",
    });

    const totalFiniquito = calcularTotalFiniquito(items);

    const setField = (field: keyof typeof formData, value: string | number) =>
        setFormData((prev) => ({ ...prev, [field]: value }));

    const updateItem = (index: number, patch: Partial<FiniquitoItemForm>) =>
        setItems((prev) => prev.map((item, i) => (i === index ? { ...item, ...patch } : item)));

    const addItem = () =>
        setItems((prev) => [
            ...prev,
            { dj1887: false, tributacion: "NO_TRIBUTABLE", descripcion: "", monto: 0 },
        ]);

    const removeItem = (index: number) =>
        setItems((prev) => prev.filter((_, i) => i !== index));

    const handleGenerate = async (e: React.FormEvent) => {
        e.preventDefault();
        setGenerating(true);
        try {
            const cantidadLiquidaciones = footer.cantidadLiquidaciones === ""
                ? undefined
                : Number(footer.cantidadLiquidaciones);

            const response = await fetch(`/api/workers/${worker.id}/documents/generate`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    type: "FINIQUITO",
                    causal,
                    items,
                    ...formData,
                    numeroChequeCuotas: footer.numeroChequeCuotas || undefined,
                    cantidadLiquidaciones,
                }),
            });

            if (!response.ok) {
                const error = await response.json();
                throw new Error(error.error || "Error al generar finiquito");
            }

            alert("Finiquito generado con éxito");
            onClose();
            router.refresh();
        } catch (error: any) {
            alert(error.message);
        } finally {
            setGenerating(false);
        }
    };

    const handleDownload = async (finiquitoId: string) => {
        setDownloadingId(finiquitoId);
        try {
            const response = await fetch(`/api/workers/${worker.id}/finiquitos/${finiquitoId}/download`);

            if (!response.ok) {
                const error = await response.json();
                throw new Error(error.error || "Error al descargar finiquito");
            }

            const data = await response.json();
            window.open(data.url, "_blank");
        } catch (error: any) {
            alert(error.message);
        } finally {
            setDownloadingId(null);
        }
    };

    const finiquitos = worker?.finiquitos || [];

    return (
        <div className="space-y-6">
            {open && (
                <div className="bg-white border border-slate-200 rounded-xl p-6 shadow-sm animate-in zoom-in-95 duration-200">
                    <div className="flex justify-between items-center mb-4">
                        <h3 className="font-semibold text-slate-900">Nuevo Finiquito</h3>
                        <button onClick={onClose} className="text-slate-400 hover:text-slate-700">
                            <XMarkIcon className="h-5 w-5" />
                        </button>
                    </div>

                    <form onSubmit={handleGenerate} className="space-y-6">
                        {/* Header fields */}
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                            <div>
                                <label className={labelClass}>Fuente</label>
                                <input
                                    type="number"
                                    value={formData.fuente}
                                    onChange={(e) => setField("fuente", parseInt(e.target.value))}
                                    className={inputClass}
                                />
                            </div>
                            <div>
                                <label className={labelClass}>Fecha</label>
                                <input
                                    type="date"
                                    required
                                    value={formData.fecha}
                                    onChange={(e) => setField("fecha", e.target.value)}
                                    className={inputClass}
                                />
                            </div>
                            <div>
                                <label className={labelClass}>Inicio Contrato</label>
                                <input
                                    type="date"
                                    required
                                    value={formData.inicioContrato}
                                    onChange={(e) => setField("inicioContrato", e.target.value)}
                                    className={inputClass}
                                />
                            </div>
                            <div>
                                <label className={labelClass}>Fin Contrato</label>
                                <input
                                    type="date"
                                    required
                                    value={formData.finContrato}
                                    onChange={(e) => setField("finContrato", e.target.value)}
                                    className={inputClass}
                                />
                            </div>
                            <div>
                                <label className={labelClass}>Lugar Prestación Servicios</label>
                                <input
                                    type="text"
                                    maxLength={200}
                                    value={formData.lugarPrestacion}
                                    onChange={(e) => setField("lugarPrestacion", e.target.value)}
                                    className={inputClass}
                                />
                            </div>
                            <div>
                                <label className={labelClass}>Información de Pagos</label>
                                <input
                                    type="text"
                                    maxLength={200}
                                    value={formData.informacionPagos}
                                    onChange={(e) => setField("informacionPagos", e.target.value)}
                                    className={inputClass}
                                />
                            </div>
                            <div>
                                <label className={labelClass}>Forma Pago</label>
                                <select
                                    value={formData.formaPago}
                                    onChange={(e) => setField("formaPago", e.target.value)}
                                    className={inputClass}
                                >
                                    <option value="Transferencia bancaria">Transferencia bancaria</option>
                                    <option value="Cheque">Cheque</option>
                                    <option value="Efectivo">Efectivo</option>
                                </select>
                            </div>
                            <div>
                                <label className={labelClass}>Tipo Cuenta</label>
                                <select
                                    value={formData.tipoCuenta}
                                    onChange={(e) => setField("tipoCuenta", e.target.value)}
                                    className={inputClass}
                                >
                                    <option value="">Sin especificar</option>
                                    <option value="Corriente">Corriente</option>
                                    <option value="Vista">Vista</option>
                                    <option value="Ahorro">Ahorro</option>
                                </select>
                            </div>
                            <div>
                                <label className={labelClass}>N° Cuenta</label>
                                <input
                                    type="text"
                                    value={formData.numeroCuenta}
                                    onChange={(e) => setField("numeroCuenta", e.target.value)}
                                    className={inputClass}
                                />
                            </div>
                            <div>
                                <label className={labelClass}>Banco</label>
                                <input
                                    type="text"
                                    value={formData.banco}
                                    onChange={(e) => setField("banco", e.target.value)}
                                    className={inputClass}
                                />
                            </div>
                            <div>
                                <label className={labelClass}>Retención Judicial</label>
                                <input
                                    type="text"
                                    value={formData.retencionJudicial}
                                    onChange={(e) => setField("retencionJudicial", e.target.value)}
                                    className={inputClass}
                                />
                            </div>
                            <div>
                                <label className={labelClass}>Representante legal</label>
                                <input
                                    type="text"
                                    required
                                    value={formData.representanteLegal}
                                    onChange={(e) => setField("representanteLegal", e.target.value)}
                                    className={inputClass}
                                />
                            </div>
                        </div>

                        <div>
                            <label className={labelClass}>Justificación Causal</label>
                            <textarea
                                maxLength={500}
                                rows={2}
                                value={formData.justificacionCausal}
                                onChange={(e) => setField("justificacionCausal", e.target.value)}
                                className={inputClass}
                            />
                        </div>
                        <div>
                            <label className={labelClass}>Información Adicional</label>
                            <textarea
                                maxLength={2500}
                                rows={3}
                                value={formData.informacionAdicional}
                                onChange={(e) => setField("informacionAdicional", e.target.value)}
                                className={inputClass}
                            />
                        </div>

                        <div>
                            <label className={labelClass}>Causal de Finiquito</label>
                            <select
                                required
                                value={causal}
                                onChange={(e) => setCausal(e.target.value)}
                                className={inputClass}
                            >
                                {causalOptionsOrdenadas().map((c) => (
                                    <option key={c} value={c}>
                                        {c}
                                    </option>
                                ))}
                            </select>
                        </div>

                        {/* Detalle a Pagar */}
                        <div className="space-y-3">
                            <div className="flex items-center justify-between">
                                <h4 className="text-sm font-semibold text-slate-800">Detalle a Pagar</h4>
                                <button
                                    type="button"
                                    onClick={addItem}
                                    className="inline-flex items-center gap-1 text-sm text-blue-600 hover:text-blue-800"
                                >
                                    <PlusIcon className="h-4 w-4" />
                                    Agregar ítem
                                </button>
                            </div>

                            {items.map((item, index) => (
                                <div
                                    key={index}
                                    className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end border border-slate-100 rounded-lg p-3"
                                >
                                    <div className="md:col-span-1">
                                        <label className={labelClass}>DJ 1887</label>
                                        <input
                                            type="checkbox"
                                            checked={item.dj1887}
                                            onChange={(e) => updateItem(index, { dj1887: e.target.checked })}
                                            className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                                        />
                                    </div>
                                    <div className="md:col-span-2">
                                        <label className={labelClass}>Tributación</label>
                                        <select
                                            value={item.tributacion}
                                            onChange={(e) =>
                                                updateItem(index, { tributacion: e.target.value as TributacionValor })
                                            }
                                            className={inputClass}
                                        >
                                            {TRIBUTACION_OPCIONES.map((o) => (
                                                <option key={o.value} value={o.value}>
                                                    {o.label}
                                                </option>
                                            ))}
                                        </select>
                                    </div>
                                    <div className="md:col-span-5">
                                        <label className={labelClass}>Descripción</label>
                                        <input
                                            type="text"
                                            value={item.descripcion}
                                            onChange={(e) => updateItem(index, { descripcion: e.target.value })}
                                            className={inputClass}
                                        />
                                    </div>
                                    <div className="md:col-span-3">
                                        <label className={labelClass}>Monto</label>
                                        <input
                                            type="number"
                                            step="1"
                                            value={item.monto}
                                            onChange={(e) => updateItem(index, { monto: e.target.value === "" ? 0 : parseFloat(e.target.value) })}
                                            className={inputClass}
                                        />
                                    </div>
                                    <div className="md:col-span-1 flex justify-end">
                                        <button
                                            type="button"
                                            onClick={() => removeItem(index)}
                                            disabled={items.length === 1}
                                            className="text-slate-400 hover:text-red-600 disabled:opacity-30"
                                        >
                                            <XMarkIcon className="h-5 w-5" />
                                        </button>
                                    </div>
                                </div>
                            ))}

                            <div className="flex justify-end items-center gap-2 text-sm">
                                <span className="font-semibold text-slate-600">$ Total Finiquito</span>
                                <span className="font-bold text-slate-900">{formatCurrency(totalFiniquito)}</span>
                            </div>
                        </div>

                        {/* Footer fields */}
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            <div>
                                <label className={labelClass}>N° Cheque o Cuotas</label>
                                <input
                                    type="text"
                                    value={footer.numeroChequeCuotas}
                                    onChange={(e) =>
                                        setFooter((prev) => ({ ...prev, numeroChequeCuotas: e.target.value }))
                                    }
                                    className={inputClass}
                                />
                            </div>
                            <div>
                                <label className={labelClass}>Cantidad liquidaciones adjuntas</label>
                                <input
                                    type="number"
                                    min={0}
                                    value={footer.cantidadLiquidaciones}
                                    onChange={(e) =>
                                        setFooter((prev) => ({ ...prev, cantidadLiquidaciones: e.target.value }))
                                    }
                                    className={inputClass}
                                />
                            </div>
                        </div>

                        <p className="text-xs text-slate-500 bg-slate-50 border border-slate-100 rounded-lg p-3">
                            Los montos son ingresados manualmente por el contador. El sistema no calcula topes,
                            recargos, indemnizaciones legales ni impuestos.
                        </p>

                        <div className="flex justify-end gap-2">
                            <button
                                type="button"
                                onClick={onClose}
                                className="px-4 py-2 rounded-lg font-medium text-sm text-slate-600 hover:bg-slate-100"
                            >
                                Cancelar
                            </button>
                            <button
                                type="submit"
                                disabled={generating}
                                className="inline-flex items-center gap-2 bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-lg font-medium text-sm disabled:opacity-50"
                            >
                                {generating ? (
                                    <ArrowPathIcon className="h-4 w-4 animate-spin" />
                                ) : (
                                    <PlusIcon className="h-4 w-4" />
                                )}
                                {generating ? "Generando..." : "Generar Finiquito"}
                            </button>
                        </div>
                    </form>
                </div>
            )}

            {/* Generated finiquitos list */}
            <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-sm">
                <div className="px-6 py-4 border-b border-slate-100">
                    <h3 className="font-semibold text-slate-800">Finiquitos generados</h3>
                </div>
                {finiquitos.length > 0 ? (
                    <table className="min-w-full divide-y divide-slate-200">
                        <thead className="bg-slate-50">
                            <tr>
                                <th className="px-6 py-3 text-left text-xs font-semibold text-slate-500 uppercase tracking-wider">Fecha</th>
                                <th className="px-6 py-3 text-left text-xs font-semibold text-slate-500 uppercase tracking-wider">Causal</th>
                                <th className="px-6 py-3 text-right text-xs font-semibold text-slate-500 uppercase tracking-wider">Total</th>
                                <th className="px-6 py-3 text-right text-xs font-semibold text-slate-500 uppercase tracking-wider">Acciones</th>
                            </tr>
                        </thead>
                        <tbody className="bg-white divide-y divide-slate-100">
                            {finiquitos.map((f: any) => (
                                <tr key={f.id} className="hover:bg-slate-50 transition-colors">
                                    <td className="px-6 py-4 whitespace-nowrap text-sm text-slate-900 font-medium">
                                        {format(new Date(f.createdAt), "dd/MM/yyyy HH:mm")}
                                    </td>
                                    <td className="px-6 py-4 text-sm text-slate-600 max-w-md">
                                        {f.causal}
                                    </td>
                                    <td className="px-6 py-4 whitespace-nowrap text-right text-sm font-medium text-slate-900">
                                        {formatCurrency(Number(f.totalFiniquito))}
                                    </td>
                                    <td className="px-6 py-4 whitespace-nowrap text-right text-sm font-medium">
                                        {f.comprobantePath && (
                                            <button
                                                onClick={() => handleDownload(f.id)}
                                                disabled={downloadingId === f.id}
                                                className="text-blue-600 hover:text-blue-900 inline-flex items-center gap-1.5 disabled:opacity-50"
                                            >
                                                {downloadingId === f.id ? (
                                                    <ArrowPathIcon className="h-4 w-4 animate-spin" />
                                                ) : (
                                                    <ArrowDownTrayIcon className="h-4 w-4" />
                                                )}
                                                PDF
                                            </button>
                                        )}
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                ) : (
                    <div className="text-center py-12">
                        <DocumentTextIcon className="mx-auto h-12 w-12 text-slate-300" />
                        <h3 className="mt-2 text-sm font-medium text-slate-900">Sin finiquitos generados</h3>
                        <p className="mt-1 text-sm text-slate-500">No se han generado finiquitos para este trabajador.</p>
                    </div>
                )}
            </div>
        </div>
    );
}
