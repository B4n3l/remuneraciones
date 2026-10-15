import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/auth";
import { prisma } from "@/lib/db";
import { getWorkerDocumentSignedUrl } from "@/lib/storage";

interface RouteParams {
    params: Promise<{ id: string; finiquitoId: string }>;
}

// GET /api/workers/[id]/finiquitos/[finiquitoId]/download - URL firmada del finiquito
export async function GET(request: NextRequest, { params }: RouteParams) {
    try {
        const session = await auth();
        if (!session) {
            return NextResponse.json({ error: "No autorizado" }, { status: 401 });
        }

        const { id, finiquitoId } = await params;

        const finiquito = await prisma.finiquito.findUnique({
            where: { id: finiquitoId },
            include: { worker: { select: { companyId: true } } },
        });

        if (!finiquito || finiquito.workerId !== id || !finiquito.comprobantePath) {
            return NextResponse.json({ error: "Finiquito no encontrado" }, { status: 404 });
        }

        // IDOR fix: validate company access (same pattern as other worker routes)
        if (session.user.role !== "SUPER_ADMIN") {
            const hasAccess = await prisma.userCompany.findFirst({
                where: {
                    userId: session.user.id,
                    companyId: finiquito.worker.companyId,
                },
            });
            if (!hasAccess) {
                return NextResponse.json({ error: "Sin acceso a esta empresa" }, { status: 403 });
            }
        }

        const url = await getWorkerDocumentSignedUrl(finiquito.comprobantePath);

        return NextResponse.json({
            url,
            nombre: "Finiquito",
            mimeType: "application/pdf",
        });
    } catch (error) {
        console.error("Error downloading finiquito:", error);
        return NextResponse.json({ error: "Error al descargar finiquito" }, { status: 500 });
    }
}
