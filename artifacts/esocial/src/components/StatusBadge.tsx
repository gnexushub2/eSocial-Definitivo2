import { cn } from "@/lib/utils";

const statusConfig: Record<string, { label: string; className: string }> = {
  sent: { label: "Lote recebido", className: "bg-green-100 text-green-800 border-green-200" },
  enviado: { label: "Lote recebido", className: "bg-green-100 text-green-800 border-green-200" },
  processado: { label: "Escrituração confirmada", className: "bg-green-100 text-green-800 border-green-200" },
  rejeitado: { label: "Rejeitado", className: "bg-red-100 text-red-800 border-red-200" },
  error: { label: "Erro", className: "bg-red-100 text-red-800 border-red-200" },
  erro: { label: "Erro", className: "bg-red-100 text-red-800 border-red-200" },
  pending: { label: "Pendente", className: "bg-amber-100 text-amber-800 border-amber-200" },
  pendente: { label: "Pendente", className: "bg-amber-100 text-amber-800 border-amber-200" },
  processing: { label: "Processando", className: "bg-blue-100 text-blue-800 border-blue-200" },
  processando: { label: "Processando", className: "bg-blue-100 text-blue-800 border-blue-200" },
  xml_generated: { label: "XML gerado — envio pendente", className: "bg-amber-100 text-amber-800 border-amber-200" },
};

export default function StatusBadge({ status }: { status: string }) {
  const config = statusConfig[status.toLowerCase()] ?? {
    label: status,
    className: "bg-gray-100 text-gray-700 border-gray-200",
  };
  return (
    <span
      className={cn(
        "inline-flex items-center px-2 py-0.5 rounded text-xs font-medium border",
        config.className
      )}
    >
      {config.label}
    </span>
  );
}
