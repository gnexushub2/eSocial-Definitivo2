---
name: S-2500 tpContr, origem, remuneracao, infoCCP — XSD corrections
description: Critical corrections to S-2500 field semantics found by auditing v_S_01_03_00 XSD. Applied July 2026.
---

## TS_origem — apenas 3 valores válidos (não 7)
- `1` = Processo judicial trabalhista → `dadosCompl/infoProcJud` obrigatório
- `2` = Demanda submetida à CCP ou ao NINTER → `dadosCompl/infoCCP` obrigatório
- `3` = Processo da Justiça Comum → `dadosCompl/infoProcJud` obrigatório

Qualquer outro texto legacy (TAC, PERT, rescisória, etc.) → não existe no XSD → mapear para `1`.
CCP/NINTER (texto antigo) → `2`.

**Why:** O XSD TS_origem em tipos.xsd só tem 3 values. Nosso código anterior tinha 7 valores incorretos.

**How to apply:** `origemCode()` em esocial-xml.ts, `mapOrigem()` em NovaTransmissao.tsx e opções de select em ambos os forms aceitam apenas 1/2/3.

---

## infoContr/tpContr — 9 códigos de SITUAÇÃO (não categoria do trabalhador)
- `1` = Vínculo registrado no eSocial, sem alteração de datas
- `2` = Vínculo registrado no eSocial, com alteração de data de admissão
- `3` = Vínculo registrado no eSocial, com inclusão/alteração de data de desligamento
- `4` = Vínculo registrado no eSocial, com alteração de admissão e desligamento
- `5` = Reconhecimento de vínculo empregatício (empregado não registrado)
- `6` = Sem vínculo empregatício — TSVE (contribuinte individual, diretor, etc.)
- `7` = Vínculo formalizado em período anterior ao eSocial
- `8` = Responsabilidade indireta
- `9` = Unicidade contratual

`codCateg` (ex: 101, 104) é um CAMPO SEPARADO para a categoria do trabalhador.

**Why:** O campo `tpContr` descreve a SITUAÇÃO do vínculo em relação ao eSocial, não o tipo de trabalhador. A confusão causava XML inválido (valores 10-13 não existem no XSD).

**How to apply:** `mapTpContr()` em NovaTransmissao.tsx e select de tpContr em ambos os forms usam apenas 1-9. Legados "Empregado/CLT" → `1`; "Contrib. Individual/Diretor" → `6`.

---

## remuneracao — OBRIGATÓRIO quando tpContr≠6 E tpRegTrab=1 (CLT)
Campos dentro de `infoCompl` (ANTES de `infoVinc`):
- `dtRemun` (xs:date) — data de vigência; default = dtAdm
- `vrSalFx` (decimal) — valor do salário base
- `undSalFixo` — `1`=hora `2`=dia `3`=semana `4`=quinzena `5`=mês (padrão) `6`=tarefa `7`=variável

CONDICAO_GRUPO: O (obrigatório) quando tpContr≠6 e tpRegTrab=1; N (proibido) quando tpRegTrab=2.

**Why:** Completamente ausente antes desta correção. Causa rejeição do XML pelo eSocial para qualquer processo CLT.

**How to apply:** `esocial-xml.ts` → `remuneracaoXml` emitido dentro de `<infoCompl>` antes de `<infoVinc>`. UI em NovaTransmissao.tsx mostra campos vrSalFx e undSalFixo quando tpContr≠6 e tpRegTrab=1. Enriquecimento em transmissions.ts lê `pf.remuneracaoBase`.

---

## dadosCompl/infoCCP — obrigatório para origem=2
Campos:
- `dtCCP` (xs:date) — data da celebração
- `tpCCP` — `1`=CCP empresa `2`=CCP sindicato `3`=NINTER
- `cnpjCCP` — obrigatório quando tpCCP=2 ou 3

**Why:** dadosCompl usa xs:choice entre infoProcJud (orig 1/3) e infoCCP (orig 2). Para orig=2 o código antigo não emitia nada → XML inválido.

**How to apply:** `esocial-xml.ts` → `dadosComplXml` agora tem branch para origNum===2. UI em NovaTransmissao.tsx mostra campos dtCCP/tpCCP/cnpjCCP quando d25.origem==="2". Enriquecimento em transmissions.ts lê `pf.dataConciliacao` e `pf.ambitoConciliacao`.
