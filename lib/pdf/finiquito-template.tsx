import { Document, Page, Text, View, StyleSheet } from "@react-pdf/renderer";

const styles = StyleSheet.create({
    page: {
        padding: 50,
        fontSize: 10,
        fontFamily: "Helvetica",
        lineHeight: 1.5,
    },
    header: {
        marginBottom: 20,
        borderBottom: "1 solid #eee",
        paddingBottom: 10,
    },
    companyName: {
        fontSize: 12,
        fontWeight: "bold",
        textTransform: "uppercase",
    },
    companyRut: {
        fontSize: 10,
        color: "#666",
    },
    title: {
        fontSize: 16,
        fontWeight: "bold",
        textAlign: "center",
        marginTop: 20,
        textDecoration: "underline",
    },
    subtitle: {
        fontSize: 9,
        textAlign: "center",
        color: "#666",
        marginTop: 4,
        marginBottom: 20,
    },
    sectionTitle: {
        fontSize: 11,
        fontWeight: "bold",
        marginBottom: 8,
    },
    detailTitle: {
        fontSize: 11,
        fontWeight: "bold",
        marginTop: 20,
        marginBottom: 8,
    },
    row: {
        flexDirection: "row",
        marginBottom: 4,
    },
    label: {
        width: "42%",
    },
    value: {
        width: "58%",
        fontWeight: "bold",
    },
    paragraph: {
        textAlign: "justify",
        marginBottom: 6,
    },
    bold: {
        fontWeight: "bold",
    },
    table: {
        border: "1 solid #999",
        marginTop: 4,
    },
    tableHeaderRow: {
        flexDirection: "row",
        backgroundColor: "#eee",
        borderBottom: "1 solid #999",
    },
    tableRow: {
        flexDirection: "row",
        borderBottom: "0.5 solid #ddd",
    },
    cellDj: {
        width: "10%",
        padding: 4,
        borderRight: "0.5 solid #ddd",
    },
    cellTrib: {
        width: "20%",
        padding: 4,
        borderRight: "0.5 solid #ddd",
    },
    cellDesc: {
        width: "45%",
        padding: 4,
        borderRight: "0.5 solid #ddd",
    },
    cellMonto: {
        width: "25%",
        padding: 4,
        textAlign: "right",
    },
    tableHeaderText: {
        fontWeight: "bold",
    },
    totalRow: {
        flexDirection: "row",
        marginTop: 8,
        justifyContent: "flex-end",
    },
    totalLabel: {
        fontWeight: "bold",
        marginRight: 10,
    },
    totalValue: {
        fontWeight: "bold",
    },
    totalWords: {
        marginTop: 4,
        fontSize: 9,
        textAlign: "right",
        color: "#333",
    },
    footer: {
        marginTop: 40,
        flexDirection: "row",
        justifyContent: "space-between",
    },
    signatureBox: {
        width: "45%",
        borderTop: "1 solid #000",
        paddingTop: 8,
        textAlign: "center",
        fontSize: 9,
    },
});

function formatCurrency(value: number): string {
    return new Intl.NumberFormat("es-CL", {
        style: "currency",
        currency: "CLP",
        minimumFractionDigits: 0,
    }).format(value);
}

export interface FiniquitoPdfItem {
    dj1887: boolean;
    tributacionLabel: string; // "Tributable" | "No tributable"
    descripcion: string;
    monto: number;
}

export interface FiniquitoPdfData {
    companyName: string;
    companyRut: string;
    workerName: string;
    workerRut: string;
    cargo: string;

    fuente: number;
    fecha: string;            // preformatted PPP
    inicioContrato: string;   // preformatted PPP
    finContrato: string;      // preformatted PPP
    lugarPrestacion: string;
    informacionPagos: string;
    formaPago: string;
    tipoCuenta?: string;
    numeroCuenta?: string;
    banco?: string;
    retencionJudicial?: string;
    representanteLegal: string;

    causal: string;                 // verbatim official text
    justificacionCausal: string;
    informacionAdicional: string;

    items: FiniquitoPdfItem[];
    totalFiniquito: number;
    totalEnPalabras: string;        // numeroEnPalabras(totalFiniquito)

    numeroChequeCuotas?: string;
    cantidadLiquidaciones?: number;

    currentDate: string;            // preformatted PPP
}

export function FiniquitoTemplate({ data }: { data: FiniquitoPdfData }) {
    const medioPago = [
        data.formaPago,
        data.banco ? `Banco ${data.banco}` : undefined,
        data.tipoCuenta ? `Cuenta ${data.tipoCuenta}` : undefined,
        data.numeroCuenta ? `N° ${data.numeroCuenta}` : undefined,
    ]
        .filter(Boolean)
        .join(" — ");

    return (
        <Document>
            <Page size="LETTER" style={styles.page}>
                {/* Header */}
                <View style={styles.header}>
                    <Text style={styles.companyName}>{data.companyName}</Text>
                    <Text style={styles.companyRut}>RUT: {data.companyRut}</Text>
                </View>

                <Text style={styles.title}>FINIQUITO</Text>
                <Text style={styles.subtitle}>Código del Trabajo de Chile</Text>

                {/* Empleador / Trabajador data */}
                <Text style={styles.sectionTitle}>Antecedentes</Text>
                <View>
                    <View style={styles.row}>
                        <Text style={styles.label}>Empresa:</Text>
                        <Text style={styles.value}>{data.companyName}</Text>
                    </View>
                    <View style={styles.row}>
                        <Text style={styles.label}>RUT Empresa:</Text>
                        <Text style={styles.value}>{data.companyRut}</Text>
                    </View>
                    <View style={styles.row}>
                        <Text style={styles.label}>Trabajador(a):</Text>
                        <Text style={styles.value}>{data.workerName}</Text>
                    </View>
                    <View style={styles.row}>
                        <Text style={styles.label}>RUT Trabajador(a):</Text>
                        <Text style={styles.value}>{data.workerRut}</Text>
                    </View>
                    <View style={styles.row}>
                        <Text style={styles.label}>Cargo:</Text>
                        <Text style={styles.value}>{data.cargo}</Text>
                    </View>
                    <View style={styles.row}>
                        <Text style={styles.label}>Fuente:</Text>
                        <Text style={styles.value}>{data.fuente}</Text>
                    </View>
                    <View style={styles.row}>
                        <Text style={styles.label}>Fecha:</Text>
                        <Text style={styles.value}>{data.fecha}</Text>
                    </View>
                    <View style={styles.row}>
                        <Text style={styles.label}>Inicio Contrato:</Text>
                        <Text style={styles.value}>{data.inicioContrato}</Text>
                    </View>
                    <View style={styles.row}>
                        <Text style={styles.label}>Fin Contrato:</Text>
                        <Text style={styles.value}>{data.finContrato}</Text>
                    </View>
                    <View style={styles.row}>
                        <Text style={styles.label}>Lugar Prestación Servicios:</Text>
                        <Text style={styles.value}>{data.lugarPrestacion}</Text>
                    </View>
                    <View style={styles.row}>
                        <Text style={styles.label}>Información de Pagos:</Text>
                        <Text style={styles.value}>{data.informacionPagos}</Text>
                    </View>
                </View>

                {/* Causal */}
                <Text style={styles.detailTitle}>Causal de Finiquito</Text>
                <View>
                    <Text style={styles.paragraph}>
                        <Text style={styles.bold}>{data.causal}</Text>
                    </Text>
                    <Text style={styles.paragraph}>
                        <Text style={styles.bold}>Justificación Causal: </Text>
                        {data.justificacionCausal}
                    </Text>
                    <Text style={styles.paragraph}>
                        <Text style={styles.bold}>Información Adicional: </Text>
                        {data.informacionAdicional}
                    </Text>
                </View>

                {/* Detalle a Pagar */}
                <Text style={styles.detailTitle}>Detalle a Pagar</Text>
                <View style={styles.table}>
                    <View style={styles.tableHeaderRow}>
                        <Text style={[styles.cellDj, styles.tableHeaderText]}>DJ 1887</Text>
                        <Text style={[styles.cellTrib, styles.tableHeaderText]}>Tributación</Text>
                        <Text style={[styles.cellDesc, styles.tableHeaderText]}>Descripción</Text>
                        <Text style={[styles.cellMonto, styles.tableHeaderText]}>Monto</Text>
                    </View>
                    {data.items.map((item, index) => (
                        <View key={index} style={styles.tableRow}>
                            <Text style={styles.cellDj}>{item.dj1887 ? "Sí" : "No"}</Text>
                            <Text style={styles.cellTrib}>{item.tributacionLabel}</Text>
                            <Text style={styles.cellDesc}>{item.descripcion}</Text>
                            <Text style={styles.cellMonto}>{formatCurrency(item.monto)}</Text>
                        </View>
                    ))}
                </View>

                <View style={styles.totalRow}>
                    <Text style={styles.totalLabel}>$ Total Finiquito</Text>
                    <Text style={styles.totalValue}>{formatCurrency(data.totalFiniquito)}</Text>
                </View>
                <Text style={styles.totalWords}>Son: {data.totalEnPalabras}</Text>

                {/* Footer / Forma de pago */}
                <Text style={styles.detailTitle}>Forma de Pago</Text>
                <View>
                    <View style={styles.row}>
                        <Text style={styles.label}>Forma de Pago:</Text>
                        <Text style={styles.value}>{medioPago}</Text>
                    </View>
                    {data.numeroChequeCuotas ? (
                        <View style={styles.row}>
                            <Text style={styles.label}>N° Cheque o Cuotas:</Text>
                            <Text style={styles.value}>{data.numeroChequeCuotas}</Text>
                        </View>
                    ) : null}
                    {typeof data.cantidadLiquidaciones === "number" ? (
                        <View style={styles.row}>
                            <Text style={styles.label}>Cantidad liquidaciones adjuntas:</Text>
                            <Text style={styles.value}>{data.cantidadLiquidaciones}</Text>
                        </View>
                    ) : null}
                    {data.retencionJudicial ? (
                        <View style={styles.row}>
                            <Text style={styles.label}>Retención Judicial:</Text>
                            <Text style={styles.value}>{data.retencionJudicial}</Text>
                        </View>
                    ) : null}
                </View>

                {/* Signatures */}
                <View style={styles.footer}>
                    <View style={styles.signatureBox}>
                        <Text>{data.representanteLegal}</Text>
                        <Text>RUT: {data.companyRut}</Text>
                        <Text>Empleador</Text>
                    </View>
                    <View style={styles.signatureBox}>
                        <Text>{data.workerName}</Text>
                        <Text>RUT: {data.workerRut}</Text>
                        <Text>Trabajador(a)</Text>
                    </View>
                </View>
            </Page>
        </Document>
    );
}
