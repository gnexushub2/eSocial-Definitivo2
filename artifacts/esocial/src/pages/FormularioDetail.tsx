import { Link, useParams } from "wouter";
import AppLayout from "@/components/layout/AppLayout";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useGetProcessForm, getGetProcessFormQueryKey } from "@workspace/api-client-react";
import { ArrowLeft, Send, ExternalLink } from "lucide-react";

function Row({ label, value }: { label: string; value?: string | null }) {
  if (!value) return null;
  return (
    <div className="flex justify-between gap-4 py-2 border-b border-border/60 last:border-0">
      <span className="text-sm text-muted-foreground shrink-0">{label}</span>
      <span className="text-sm font-medium text-right break-words max-w-[60%]">{value}</span>
    </div>
  );
}

export default function FormularioDetail() {
  const { id } = useParams<{ id: string }>();
  const { data: form, isLoading } = useGetProcessForm(Number(id), {
    query: { queryKey: getGetProcessFormQueryKey(Number(id)) },
  });

  if (isLoading) return <AppLayout title="Formulário"><div className="text-sm text-muted-foreground">Carregando...</div></AppLayout>;
  if (!form) return <AppLayout title="Formulário"><div className="text-sm text-muted-foreground">Formulário não encontrado.</div></AppLayout>;

  return (
    <AppLayout
      title={form.nomeReclamante}
      actions={
        <div className="flex gap-2">
          <Button variant="ghost" size="sm" asChild>
            <Link href="/formularios"><ArrowLeft className="h-3.5 w-3.5 mr-1.5" />Voltar</Link>
          </Button>
          <Button size="sm" asChild>
            <Link href={`/nova-transmissao?formId=${form.id}`}>
              <Send className="h-3.5 w-3.5 mr-1.5" />
              Criar Transmissão
            </Link>
          </Button>
        </div>
      }
    >
      <div className="max-w-2xl space-y-6">

        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-sm font-semibold">Identificação</CardTitle></CardHeader>
          <CardContent>
            <Row label="Escritório informante" value={form.escritorioInformante} />
            <Row label="Número do processo" value={form.numeroProcesso} />
            <Row label="Tipo de ação" value={form.tipoAcao} />
            <Row label="Nome do reclamante" value={form.nomeReclamante} />
            <Row label="CPF do reclamante" value={form.cpfReclamante} />
            <Row label="Cliente" value={form.cliente} />
            {form.linkIntegra && (
              <div className="flex justify-between gap-4 py-2 border-b border-border/60">
                <span className="text-sm text-muted-foreground">Íntegra do processo</span>
                <a href={form.linkIntegra} target="_blank" rel="noopener noreferrer"
                  className="text-sm font-medium text-primary hover:underline flex items-center gap-1">
                  Abrir <ExternalLink className="h-3 w-3" />
                </a>
              </div>
            )}
            <Row label="Razão social declarante" value={form.razaoSocialDeclarante} />
            <Row label="CNPJ declarante" value={form.cnpjDeclarante} />
            <Row label="Tipo inscrição declarante" value={form.tipoInscricaoDeclarante} />
            <Row label="Unidade de negócio" value={form.unidadeNegocioDeclarante} />
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-sm font-semibold">Processo</CardTitle></CardHeader>
          <CardContent>
            <Row label="Tipo de processo" value={form.tipoProcesso} />
            <Row label="Reclamada principal" value={form.razaoSocialReclamada} />
            <Row label="CNPJ reclamada" value={form.cnpjReclamada} />
            <Row label="Distribuição" value={form.dataDistribuicao} />
            <Row label="Fase atual" value={form.faseAtual} />
            <Row label="Comarca" value={form.comarca} />
            <Row label="UF" value={form.uf} />
            <Row label="Vara" value={form.vara} />
            <Row label="Data sentença/homologação" value={form.dataSentencaHomologacao} />
            <Row label="Data conciliação CCP/NINTER" value={form.dataConciliacao} />
            <Row label="Âmbito conciliação" value={form.ambitoConciliacao} />
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-sm font-semibold">Sindicato & Cliente</CardTitle></CardHeader>
          <CardContent>
            <Row label="Sindicato" value={form.razaoSocialSindicato} />
            <Row label="CNPJ sindicato" value={form.cnpjSindicato} />
            <Row label="Razão social cliente" value={form.razaoSocialCliente} />
            <Row label="CNPJ cliente" value={form.cnpjCliente} />
            <Row label="Tipo inscrição cliente" value={form.tipoInscricaoCliente} />
            <Row label="Unidade de negócio cliente" value={form.unidadeNegocioCliente} />
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-sm font-semibold">Gatilhos & Estratégia</CardTitle></CardHeader>
          <CardContent>
            {form.incidenciaFGTS && (
              <div className={`mb-2 rounded-lg border px-4 py-3 flex items-start gap-2 ${
                form.incidenciaFGTS.toLowerCase().includes("sem")
                  ? "bg-amber-50 border-amber-200"
                  : form.incidenciaFGTS.toLowerCase().includes("darf")
                  ? "bg-red-50 border-red-200"
                  : "bg-blue-50 border-blue-200"
              }`}>
                <span className="text-xs font-bold mr-1">FGTS:</span>
                <span className="text-xs">{form.incidenciaFGTS}</span>
              </div>
            )}
            <Row label="Incidência de FGTS" value={form.incidenciaFGTS} />
            <Row label="Gatilho S-2500" value={form.gatilhoS2500} />
            <Row label="Gatilho S-2500 (2ª ocorrência)" value={form.gatilhoS2500Secundario} />
            <Row label="Obrigação deferida" value={form.obrigacaoDeferida} />
            <Row label="Prazo deferido" value={form.prazoDeferido} />
            <Row label="Gatilho S-2501" value={form.gatilhoS2501} />
            <Row label="Estratégia cálculos" value={form.estrategiaCalculos} />
            <Row label="Estratégia quitação" value={form.estrategiaQuitacao} />
            <Row label="Fluxo normal eSocial" value={form.fluxoNormalEsocial} />
            <Row label="Data pagamento contribuições" value={form.dataPagamentoContribuicoes} />
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-sm font-semibold">Vínculo Trabalhista</CardTitle></CardHeader>
          <CardContent>
            <Row label="Regime trabalhista" value={form.regimeTrabalhista} />
            <Row label="Regime previdenciário" value={form.regimePrevidenciario} />
            <Row label="Tempo parcial" value={form.tempoParcial} />
            <Row label="Tipo de contrato" value={form.tipoContrato} />
            <Row label="Data de admissão" value={form.dataAdmissao} />
            <Row label="Status do contrato" value={form.statusContrato} />
            <Row label="Data de demissão" value={form.dataDesligamento} />
            <Row label="Motivo desligamento" value={form.motivoDesligamento} />
            <Row label="Data aviso prévio" value={form.dataAvisoPrevio} />
            <Row label="Base de remuneração" value={form.remuneracaoBase ? `R$ ${form.remuneracaoBase}` : null} />
            <Row label="Base do 13º salário" value={form.baseDecimoTerceiro ? `R$ ${form.baseDecimoTerceiro}` : null} />
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-sm font-semibold">Decisões Judiciais</CardTitle></CardHeader>
          <CardContent>
            <Row label="Reintegração deferida" value={form.reintegracao} />
            <Row label="Data reintegração" value={form.dataReintegracao} />
            <Row label="Unicidade contratual" value={form.unicidadeContratual} />
            <Row label="Data unicidade contratual" value={form.dataUnicidadeContratual} />
            <Row label="Sucessão empresarial" value={form.sucessaoEmpresarial} />
            <Row label="Data sucessão empresarial" value={form.dataSucessaoEmpresarial} />
            <Row label="Reconhecimento de categoria" value={form.reconhecimentoCategoria} />
            <Row label="Novo CBO" value={form.novoCbo} />
          </CardContent>
        </Card>

        {(form.competenciaInicial || form.competenciaFinal || form.repercussaoProcesso || form.observacoes) && (
          <Card>
            <CardHeader className="pb-2"><CardTitle className="text-sm font-semibold">Competências & Observações</CardTitle></CardHeader>
            <CardContent>
              <Row label="Repercussão" value={form.repercussaoProcesso} />
              <Row label="Competência inicial" value={form.competenciaInicial} />
              <Row label="Competência final" value={form.competenciaFinal} />
              <Row label="Observações" value={form.observacoes} />
            </CardContent>
          </Card>
        )}

      </div>
    </AppLayout>
  );
}
