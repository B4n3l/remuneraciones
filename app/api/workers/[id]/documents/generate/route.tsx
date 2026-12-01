import { prisma } from "@/lib/db";
import { uploadWorkerDocument } from "@/lib/storage";
import { pdf } from "@react-pdf/renderer";
import { IndefinidoContract, PlazoFijoContract, ObraFaenaContract } from "@/lib/pdf/contract-templates";
import { VacationVoucher } from "@/lib/pdf/vacation-templates";
import { AnexoContract } from "@/lib/pdf/anexo-template";
import { numeroEnPalabras } from "@/lib/numero-en-palabras";
import { FiniquitoTemplate } from "@/lib/pdf/finiquito-template";
import { finiquitoGenerateSchema } from "@/lib/finiquito/schema";
import { calcularTotalFiniquito } from "@/lib/finiquito/totals";
import { tributacionLabel } from "@/lib/finiquito/tributacion";
import { NextResponse } from "next/server";
import { auth } from "@/auth";
import React from 'react';
import { format, addDays } from "date-fns";
import { es } from "date-fns/locale";
import { z } from "zod";

const anexoSchema = z.object({
    type: z.literal("ANEXO"),
    cambioCargo: z.string().optional(),
    nuevoSueldo: z.number().optional(),
    cambioJornada: z.string().optional(),
    otros: z.string().optional(),
    fechaEfectiva: z.string().min(1, "Fecha efectiva es requerida"),
});

export async function POST(
    req: Request,
    { params }: { params: Promise<{ id: string }> }
) {
    const session = await auth();
    if (!session) {
        return NextResponse.json({ error: "No autorizado" }, { status: 401 });
    }

    try {
        const { id } = await params;
        const body = await req.json();
        const { type } = body; // CONTRATO, VACACIONES, etc.

        const worker = await prisma.worker.findUnique({
            where: { id },
            include: { 
                company: true,
                healthPlan: true
            }
        });

        if (!worker) {
            return NextResponse.json({ error: "Trabajador no encontrado" }, { status: 404 });
        }

        if (type === "CONTRATO") {
            // Get the latest contract data from DB or from the request
            const contractData = await prisma.contract.findFirst({
                where: { workerId: id },
                orderBy: { createdAt: 'desc' }
            });

            if (!contractData) {
                return NextResponse.json({ error: "No hay datos de contrato registrados para este trabajador" }, { status: 400 });
            }

            // Prepare data for PDF
            const pdfData = {
                companyName: worker.company.razonSocial,
                companyRut: worker.company.rut,
                companyEmail: worker.company.email || undefined,
                companyDomicilio: worker.company.direccion,
                companyComuna: worker.company.comuna,
                legalRep: contractData.legalRep || worker.company.legalRep || "Representante Legal",
                legalRepRut: contractData.legalRepRut || worker.company.legalRepRut || "",
                workerName: `${worker.nombres} ${worker.apellidoPaterno} ${worker.apellidoMaterno}`,
                workerRut: worker.rut,
                workerEmail: worker.email || undefined,
                workerNacimiento: worker.fechaNacimiento ? format(new Date(worker.fechaNacimiento), "PPP", { locale: es }) : undefined,
                workerNacionalidad: worker.nacionalidad || "Chilena",
                workerEstadoCivil: worker.estadoCivil || undefined,
                workerProfesion: worker.profesion || undefined,
                workerDomicilio: worker.domicilio || undefined,
                workerComuna: worker.comuna || undefined,
                workerCiudad: worker.ciudad || undefined,
                type: contractData.type,
                startDate: format(new Date(contractData.startDate), "PPP", { locale: es }),
                endDate: contractData.endDate ? format(new Date(contractData.endDate), "PPP", { locale: es }) : undefined,
                fechaIngreso: format(new Date(worker.fechaIngreso), "PPP", { locale: es }),
                cargo: contractData.cargo,
                jornada: contractData.jornada,
                schedule: contractData.schedule,
                workplace: contractData.workplace,
                comunaTrabajo: contractData.comunaTrabajo || undefined,
                baseSalary: Number(contractData.baseSalary),
                sueldoEnPalabras: numeroEnPalabras(Number(contractData.baseSalary)),
                benefits: contractData.benefits || undefined,
                obraDetails: contractData.obraDetails || undefined,
                formaPago: contractData.formaPago || undefined,
                periodicidad: contractData.periodicidad || undefined,
                minutosColacion: contractData.minutosColacion ?? 30,
                tipoGratificacion: worker.tipoGratificacion,
                gratificacionPactada: worker.gratificacionPactada ? Number(worker.gratificacionPactada) : undefined,
            };

            // Render PDF to buffer
            let MyDocument;
            if (contractData.type === "INDEFINIDO") MyDocument = IndefinidoContract;
            else if (contractData.type === "PLAZO_FIJO") MyDocument = PlazoFijoContract;
            else MyDocument = ObraFaenaContract;

            const blob = await pdf(<MyDocument data={pdfData as any} />).toBlob();
            const buffer = Buffer.from(await blob.arrayBuffer());

            // Upload to Storage
            const fileName = `contrato_${worker.apellidoPaterno}_${Date.now()}.pdf`;
            const uploadResult = await uploadWorkerDocument(id, buffer, fileName);

            // Save to DB
            const doc = await prisma.documentoTrabajador.create({
                data: {
                    workerId: id,
                    nombre: `Contrato ${contractData.type} - ${format(new Date(), "yyyy-MM-dd")}`,
                    tipo: "CONTRATO",
                    storagePath: uploadResult.path,
                    tamanioBytes: buffer.length,
                    mimeType: "application/pdf"
                }
            });

            return NextResponse.json(doc);
        }

        if (type === "VACACIONES") {
            const { startDate, endDate, totalDays, anioServicio } = body;

            if (!startDate || !endDate || !totalDays || !anioServicio) {
                return NextResponse.json({ error: "Faltan datos de vacaciones (startDate, endDate, totalDays, anioServicio)" }, { status: 400 });
            }

            // Server-side validation. The client-sent totalDays is respected as
            // the accountant's override; it is NOT recomputed here.
            if (!totalDays || totalDays <= 0) {
                return NextResponse.json({ error: "Los días hábiles deben ser mayor a 0" }, { status: 400 });
            }
            if (new Date(endDate) < new Date(startDate)) {
                return NextResponse.json({ error: "La fecha de término no puede ser anterior a la fecha de inicio" }, { status: 400 });
            }

            const fechaRegreso = addDays(new Date(endDate), 1);

            // Prepare data for PDF
            const pdfData = {
                companyName: worker.company.razonSocial,
                companyRut: worker.company.rut,
                workerName: `${worker.nombres} ${worker.apellidoPaterno} ${worker.apellidoMaterno}`,
                workerRut: worker.rut,
                cargo: worker.cargo,
                anioServicio: anioServicio,
                startDate: format(new Date(startDate), "PPP", { locale: es }),
                endDate: format(new Date(endDate), "PPP", { locale: es }),
                totalDays: totalDays,
                returnDate: format(fechaRegreso, "PPP", { locale: es }),
                currentDate: format(new Date(), "PPP", { locale: es })
            };

            const blob = await pdf(<VacationVoucher data={pdfData} />).toBlob();
            const buffer = Buffer.from(await blob.arrayBuffer());

            // Upload to Storage
            const fileName = `vacaciones_${worker.apellidoPaterno}_${Date.now()}.pdf`;
            const uploadResult = await uploadWorkerDocument(id, buffer, fileName);

            // Save to DB
            const doc = await prisma.documentoTrabajador.create({
                data: {
                    workerId: id,
                    nombre: `Vacaciones - ${format(new Date(startDate), "yyyy-MM-dd")}`,
                    tipo: "VACACIONES",
                    storagePath: uploadResult.path,
                    tamanioBytes: buffer.length,
                    mimeType: "application/pdf"
                }
            });

            // Also create a record in Vacacion model
            await prisma.vacacion.create({
                data: {
                    workerId: id,
                    fechaInicio: new Date(startDate),
                    fechaFin: new Date(endDate),
                    diasHabiles: totalDays,
                    anioServicio: anioServicio,
                    fechaRegreso: fechaRegreso,
                    comprobantePath: uploadResult.path
                }
            });

            return NextResponse.json(doc);
        }

        if (type === "ANEXO") {
            const validation = anexoSchema.safeParse(body);
            if (!validation.success) {
                return NextResponse.json({ error: validation.error.issues.map(e => e.message).join(", ") }, { status: 400 });
            }

            const { cambioCargo, nuevoSueldo, cambioJornada, otros, fechaEfectiva } = validation.data;

            const contractData = await prisma.contract.findFirst({
                where: { workerId: id },
                orderBy: { createdAt: 'desc' }
            });

            if (!contractData) {
                return NextResponse.json({ error: "No hay datos de contrato registrados para este trabajador" }, { status: 400 });
            }

            const pdfData = {
                companyName: worker.company.razonSocial,
                companyRut: worker.company.rut,
                companyAddress: worker.company.direccion,
                legalRep: contractData.legalRep || worker.company.legalRep || "Representante Legal",
                legalRepRut: contractData.legalRepRut || worker.company.legalRepRut || "",
                workerName: `${worker.nombres} ${worker.apellidoPaterno} ${worker.apellidoMaterno}`,
                workerRut: worker.rut,
                workerAddress: "Domicilio del Trabajador",
                workerNationality: "Chilena",
                originalContractType: contractData.type,
                originalStartDate: format(new Date(contractData.startDate), "PPP", { locale: es }),
                cambioCargo,
                nuevoSueldo: nuevoSueldo ? Number(nuevoSueldo) : undefined,
                cambioJornada,
                otros,
                fechaEfectiva: format(new Date(fechaEfectiva), "PPP", { locale: es }),
                fechaAnexo: format(new Date(), "PPP", { locale: es }),
                lugarAnexo: worker.company.direccion,
            };

            const blob = await pdf(<AnexoContract data={pdfData} />).toBlob();
            const buffer = Buffer.from(await blob.arrayBuffer());

            const fileName = `anexo_${worker.apellidoPaterno}_${Date.now()}.pdf`;
            const uploadResult = await uploadWorkerDocument(id, buffer, fileName);

            const doc = await prisma.documentoTrabajador.create({
                data: {
                    workerId: id,
                    nombre: `Anexo de Contrato - ${format(new Date(), "yyyy-MM-dd")}`,
                    tipo: "ANEXO",
                    storagePath: uploadResult.path,
                    tamanioBytes: buffer.length,
                    mimeType: "application/pdf"
                }
            });

            return NextResponse.json(doc);
        }

        if (type === "FINIQUITO") {
            const parsed = finiquitoGenerateSchema.safeParse(body);
            if (!parsed.success) {
                return NextResponse.json(
                    { error: parsed.error.issues.map(e => e.message).join(", ") },
                    { status: 400 }
                );
            }
            const d = parsed.data;

            // Defensive: reject a bordered end date (matches VACACIONES validation).
            if (new Date(d.finContrato) < new Date(d.inicioContrato)) {
                return NextResponse.json(
                    { error: "La fecha de fin de contrato no puede ser anterior al inicio" },
                    { status: 400 }
                );
            }

            // Server-side total; the client never supplies a trusted total.
            const totalFiniquito = calcularTotalFiniquito(d.items);

            const pdfData = {
                companyName: worker.company.razonSocial,
                companyRut: worker.company.rut,
                workerName: `${worker.nombres} ${worker.apellidoPaterno} ${worker.apellidoMaterno}`,
                workerRut: worker.rut,
                cargo: worker.cargo,
                fuente: d.fuente,
                fecha: format(new Date(d.fecha), "PPP", { locale: es }),
                inicioContrato: format(new Date(d.inicioContrato), "PPP", { locale: es }),
                finContrato: format(new Date(d.finContrato), "PPP", { locale: es }),
                lugarPrestacion: d.lugarPrestacion,
                informacionPagos: d.informacionPagos,
                formaPago: d.formaPago,
                tipoCuenta: d.tipoCuenta || undefined,
                numeroCuenta: d.numeroCuenta || undefined,
                banco: d.banco || undefined,
                retencionJudicial: d.retencionJudicial || undefined,
                representanteLegal: d.representanteLegal,
                causal: d.causal,
                justificacionCausal: d.justificacionCausal,
                informacionAdicional: d.informacionAdicional,
                items: d.items.map((it) => ({
                    dj1887: it.dj1887,
                    tributacionLabel: tributacionLabel(it.tributacion),
                    descripcion: it.descripcion,
                    monto: it.monto,
                })),
                totalFiniquito,
                totalEnPalabras: numeroEnPalabras(totalFiniquito),
                numeroChequeCuotas: d.numeroChequeCuotas || undefined,
                cantidadLiquidaciones: d.cantidadLiquidaciones,
                currentDate: format(new Date(), "PPP", { locale: es }),
            };

            const blob = await pdf(<FiniquitoTemplate data={pdfData} />).toBlob();
            const buffer = Buffer.from(await blob.arrayBuffer());

            const fileName = `finiquito_${worker.apellidoPaterno}_${Date.now()}.pdf`;
            const uploadResult = await uploadWorkerDocument(id, buffer, fileName);

            // Three writes in one transaction: DocumentoTrabajador + Finiquito + items.
            const doc = await prisma.$transaction(async (tx) => {
                const documento = await tx.documentoTrabajador.create({
                    data: {
                        workerId: id,
                        nombre: `Finiquito - ${format(new Date(d.fecha), "yyyy-MM-dd")}`,
                        tipo: "FINIQUITO",
                        storagePath: uploadResult.path,
                        tamanioBytes: buffer.length,
                        mimeType: "application/pdf",
                    },
                });

                await tx.finiquito.create({
                    data: {
                        workerId: id,
                        fuente: d.fuente,
                        fecha: new Date(d.fecha),
                        inicioContrato: new Date(d.inicioContrato),
                        finContrato: new Date(d.finContrato),
                        lugarPrestacion: d.lugarPrestacion,
                        informacionPagos: d.informacionPagos,
                        formaPago: d.formaPago,
                        tipoCuenta: d.tipoCuenta || null,
                        numeroCuenta: d.numeroCuenta || null,
                        banco: d.banco || null,
                        justificacionCausal: d.justificacionCausal,
                        informacionAdicional: d.informacionAdicional,
                        retencionJudicial: d.retencionJudicial || null,
                        representanteLegal: d.representanteLegal,
                        causal: d.causal,
                        numeroChequeCuotas: d.numeroChequeCuotas || null,
                        cantidadLiquidaciones: d.cantidadLiquidaciones ?? null,
                        totalFiniquito,
                        comprobantePath: uploadResult.path,
                        items: {
                            create: d.items.map((it, index) => ({
                                dj1887: it.dj1887,
                                tributacion: it.tributacion,
                                descripcion: it.descripcion,
                                monto: it.monto,
                                orden: index,
                            })),
                        },
                    },
                });

                return documento;
            });

            return NextResponse.json(doc);
        }

        return NextResponse.json({ error: "Tipo de documento no soportado" }, { status: 400 });

    } catch (error: any) {
        console.error("Error generating PDF:", error);
        return NextResponse.json({ error: error.message || "Error interno del servidor" }, { status: 500 });
    }
}
