import * as https from "https";
import { spawnSync } from "child_process";
import { writeFileSync, unlinkSync } from "fs";
import { tmpdir } from "os";
import { join } from "path";
import { randomBytes } from "crypto";
import forge from "node-forge";
import { SignedXml } from "xml-crypto";
import { decryptCertificatePassword } from "./certificate-crypto.js";

// ─── eSocial webservice endpoints ──────────────────────────────────────────
// URLs oficiais do Manual de Orientação do eSocial (versão simplificada sem versão no path).
// Os endpoints de envio e consulta de produção são subdomínios distintos.
// Referência: https://webservices.producaorestrita.esocial.gov.br/servicos/empregador/enviarloteeventos/WsEnviarLoteEventos.svc
export const ESOCIAL_ENDPOINTS = {
  envio: {
    producao:
      "https://webservices.envio.esocial.gov.br/servicos/empregador/enviarloteeventos/WsEnviarLoteEventos.svc",
    homologacao:
      "https://webservices.producaorestrita.esocial.gov.br/servicos/empregador/enviarloteeventos/WsEnviarLoteEventos.svc",
  },
  consulta: {
    producao:
      "https://webservices.consulta.esocial.gov.br/servicos/empregador/consultarloteeventos/WsConsultarLoteEventos.svc",
    homologacao:
      "https://webservices.producaorestrita.esocial.gov.br/servicos/empregador/consultarloteeventos/WsConsultarLoteEventos.svc",
  },
} as const;

const ENVIO_URL = ESOCIAL_ENDPOINTS.envio;
const CONSULTA_URL = ESOCIAL_ENDPOINTS.consulta;

// SOAPAction: the WCF service contract uses the versioned namespace (v1_1_0)
// regardless of the simplified .svc URL. Confirmed by ACBr, nfephp and other
// production implementations — the new WsEnviarLoteEventos.svc URL is just a
// routing alias; the underlying WCF contract namespace has not changed.
const ENVIO_SOAP_ACTION =
  "http://www.esocial.gov.br/servicos/empregador/lote/eventos/envio/v1_1_0/ServicoEnviarLoteEventos/EnviarLoteEventos";
const CONSULTA_SOAP_ACTION =
  "http://www.esocial.gov.br/servicos/empregador/lote/eventos/envio/consulta/retornoProcessamento/v1_1_0/ServicoConsultarLoteEventos/ConsultarLoteEventos";

// ─── Certificate loading ────────────────────────────────────────────────────
export interface CertInfo {
  privateKeyPem: string;
  certPem: string;
  pfxBuffer: Buffer;
  passphrase: string;
}

/**
 * Tenta carregar via node-forge (PFX legados com RC2/DES/SHA-1).
 * Lança exceção se o formato não for suportado (PFX modernos com AES/SHA-256).
 */
function loadCertViaForge(pfxBuffer: Buffer, password: string): CertInfo {
  const pfxDer = forge.util.createBuffer(pfxBuffer.toString("binary"));
  const pfxAsn1 = forge.asn1.fromDer(pfxDer);
  const pfx = forge.pkcs12.pkcs12FromAsn1(pfxAsn1, password);

  let privateKey: forge.pki.PrivateKey | undefined;
  let cert: forge.pki.Certificate | undefined;

  for (const safeContent of pfx.safeContents) {
    for (const safeBag of safeContent.safeBags) {
      if (safeBag.type === forge.pki.oids.certBag && safeBag.cert) {
        cert = safeBag.cert;
      }
      if (
        (safeBag.type === forge.pki.oids.pkcs8ShroudedKeyBag ||
          safeBag.type === forge.pki.oids.keyBag) &&
        safeBag.key
      ) {
        privateKey = safeBag.key;
      }
    }
  }

  if (!privateKey || !cert) {
    throw new Error("Certificado inválido: chave privada ou certificado não encontrado no .pfx");
  }

  return {
    privateKeyPem: forge.pki.privateKeyToPem(privateKey as forge.pki.rsa.PrivateKey),
    certPem: forge.pki.certificateToPem(cert),
    pfxBuffer,
    passphrase: password,
  };
}

/**
 * Carrega cert/key via OpenSSL CLI — suporta PFX modernos (AES-256/SHA-256 MAC)
 * que node-forge não consegue parsear.
 */
function loadCertViaOpenSSL(pfxBuffer: Buffer, password: string): CertInfo {
  const tmpId = randomBytes(8).toString("hex");
  const pfxPath = join(tmpdir(), `esocial_${tmpId}.pfx`);
  writeFileSync(pfxPath, pfxBuffer);

  try {
    // Escapa a senha para evitar injeção em args de shell
    const passArg = `pass:${password}`;

    // Extrai chave privada (sem criptografia, sem certificados)
    const tryExtract = (args: string[]) => spawnSync("openssl", args, { encoding: "utf8" });

    let keyResult = tryExtract([
      "pkcs12", "-in", pfxPath, "-nocerts", "-nodes", "-passin", passArg,
    ]);
    // OpenSSL 3.x: PFX legados precisam de -legacy; modernos não precisam
    if (keyResult.status !== 0) {
      keyResult = tryExtract([
        "pkcs12", "-in", pfxPath, "-nocerts", "-nodes", "-passin", passArg, "-legacy",
      ]);
    }
    if (keyResult.status !== 0 || !keyResult.stdout.includes("PRIVATE KEY")) {
      throw new Error(
        `OpenSSL não extraiu a chave privada do PFX: ${(keyResult.stderr ?? "").trim() || "erro desconhecido"}.\n` +
        "Verifique se a senha do certificado está correta.",
      );
    }

    // Extrai certificado do cliente (sem CAs intermediárias)
    let certResult = tryExtract([
      "pkcs12", "-in", pfxPath, "-nokeys", "-clcerts", "-passin", passArg,
    ]);
    if (certResult.status !== 0) {
      certResult = tryExtract([
        "pkcs12", "-in", pfxPath, "-nokeys", "-clcerts", "-passin", passArg, "-legacy",
      ]);
    }
    if (certResult.status !== 0 || !certResult.stdout.includes("CERTIFICATE")) {
      throw new Error(
        `OpenSSL não extraiu o certificado do PFX: ${(certResult.stderr ?? "").trim() || "erro desconhecido"}.`,
      );
    }

    return {
      privateKeyPem: keyResult.stdout,
      certPem: certResult.stdout,
      pfxBuffer,
      passphrase: password,
    };
  } finally {
    try { unlinkSync(pfxPath); } catch { /* ignora */ }
  }
}

/**
 * Carrega certificado .pfx: tenta node-forge primeiro (rápido, sem I/O),
 * cai para OpenSSL CLI se o formato não for suportado (PFX modernos ICP-Brasil).
 */
export function loadCert(pfxBase64: string, encryptedPassword: string): CertInfo {
  const password = decryptCertificatePassword(encryptedPassword);
  const pfxBuffer = Buffer.from(pfxBase64, "base64");
  try {
    return loadCertViaForge(pfxBuffer, password);
  } catch {
    // PFX moderno (AES-256 + SHA-256 MAC) — node-forge não suporta, usa OpenSSL
    return loadCertViaOpenSSL(pfxBuffer, password);
  }
}

// ─── XML Signing ────────────────────────────────────────────────────────────
function signEventXml(innerEventXml: string, certInfo: CertInfo): string {
  // IDs gerados pelo sistema têm formato: ID + tpInsc(1) + nrInsc(14) + data(8) + hora(6) + seq(5) = 36 chars
  // Ex: ID1123456780000120250101120000 00001
  const idMatch = innerEventXml.match(/\bId="(ID\w+)"/);
  if (!idMatch) throw new Error(
    "Id do evento não encontrado no XML. Verifique se o XML foi gerado corretamente " +
    "(o elemento raiz deve ter atributo Id=\"ID...\").",
  );
  const eventId = idMatch[1];

  const certBase64 = certInfo.certPem
    .replace(/-----BEGIN CERTIFICATE-----/g, "")
    .replace(/-----END CERTIFICATE-----/g, "")
    .replace(/\n/g, "");

  // The eSocial XSD accepts the original XML canonicalization algorithm.
  // The exclusive canonicalization variant is rejected by the webservice
  // in CanonicalizationMethod, even though xml-crypto supports it.
  const xmlCanonicalization = "http://www.w3.org/TR/2001/REC-xml-c14n-20010315";
  const sig = new SignedXml({
    privateKey: certInfo.privateKeyPem,
    signatureAlgorithm: "http://www.w3.org/2001/04/xmldsig-more#rsa-sha256",
    canonicalizationAlgorithm: xmlCanonicalization,
  });

  sig.getKeyInfoContent = () =>
    `<X509Data><X509Certificate>${certBase64}</X509Certificate></X509Data>`;

  sig.addReference({
    xpath: `//*[@Id='${eventId}']`,
    transforms: [
      "http://www.w3.org/2000/09/xmldsig#enveloped-signature",
      xmlCanonicalization,
    ],
    digestAlgorithm: "http://www.w3.org/2001/04/xmlenc#sha256",
    uri: `#${eventId}`,
    isEmptyUri: false,
  });

  // eSocial expects Signature as a child of the event <eSocial> root,
  // after <evtProcTrab>/<evtContProc>, not inside the event payload element.
  sig.computeSignature(innerEventXml, {
    location: { reference: "/*", action: "append" },
  });

  return sig.getSignedXml();
}

/**
 * Sign each inner event <eSocial xmlns="...event-specific..."> element
 * within the outer lote XML. Returns the lote with all events signed.
 */
export function signLoteXml(loteXml: string, certInfo: CertInfo): string {
  let result = loteXml;

  const innerEsocialRegex =
    /(<eSocial xmlns="http:\/\/www\.esocial\.gov\.br\/schema\/evt\/[^"]+">[\s\S]*?<\/eSocial>)/g;

  let match: RegExpExecArray | null;
  while ((match = innerEsocialRegex.exec(loteXml)) !== null) {
    const innerXml = match[1];
    const signedInnerXml = signEventXml(innerXml, certInfo);
    result = result.replace(innerXml, signedInnerXml);
  }

  return result;
}

// ─── HTTPS request with mTLS ────────────────────────────────────────────────
function makeHttpsRequest(
  url: string,
  body: string,
  soapAction: string,
  certInfo: CertInfo,
  timeoutMs = 60_000,
): Promise<string> {
  // Log the exact headers sent on the wire before every webservice call so
  // endpoint / action mismatches are immediately visible in the server log.
  // SOAPAction is SOAP 1.1: sent as a separate HTTP header, value quoted.
  // Content-Type is text/xml (SOAP 1.1 — NOT application/soap+xml / SOAP 1.2).
  const soapActionHeader = `"${soapAction}"`;
  console.log(
    `[eSocial] POST ${url}\n` +
    `  Content-Type : text/xml;charset=UTF-8\n` +
    `  SOAPAction   : ${soapActionHeader}`,
  );

  return new Promise((resolve, reject) => {
    const urlObj = new URL(url);

    const options: https.RequestOptions = {
      hostname: urlObj.hostname,
      port: urlObj.port ? Number(urlObj.port) : 443,
      path: urlObj.pathname + urlObj.search,
      method: "POST",
      headers: {
        "Content-Type": "text/xml;charset=UTF-8",
        // SOAP 1.1: action is a separate HTTP header, value must be quoted.
        SOAPAction: soapActionHeader,
        "Content-Length": Buffer.byteLength(body, "utf8"),
      },
      // Usa key+cert (PEM) para mTLS ao invés de pfx+passphrase — compatível com
      // PFX modernos (AES-256/SHA-256) que o TLS do Node.js não aceita via pfx buffer.
      key: certInfo.privateKeyPem,
      cert: certInfo.certPem,
      rejectUnauthorized: true,
      timeout: timeoutMs,
    };

    const req = https.request(options, (res) => {
      let data = "";
      res.on("data", (chunk: Buffer) => {
        data += chunk.toString("utf8");
      });
      res.on("end", () => {
        if (res.statusCode && res.statusCode >= 400) {
          reject(
            new Error(
              `HTTP ${res.statusCode} do webservice eSocial: ${data.slice(0, 500)}`,
            ),
          );
        } else {
          resolve(data);
        }
      });
    });

    req.on("timeout", () => {
      req.destroy();
      reject(new Error("Timeout na comunicação com o webservice eSocial"));
    });
    req.on("error", reject);

    req.write(body, "utf8");
    req.end();
  });
}

// ─── Envio ──────────────────────────────────────────────────────────────────
export interface EnvioResult {
  protocolo: string | null;
  cdResposta: string | null;
  response: string;
}

export interface ConsultaOcorrencia {
  tipo: string | null;
  codigo: string | null;
  descricao: string;
}

export interface ConsultaEvento {
  id: string | null;
  cdResposta: string | null;
  descricao: string | null;
  ocorrencias: ConsultaOcorrencia[];
}

export interface ParsedConsultaResponse {
  loteCdResposta: string | null;
  eventos: ConsultaEvento[];
}

function readXmlTag(xml: string, tagName: string): string | null {
  const escapedTagName = tagName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const match = xml.match(
    new RegExp(
      `<(?:[\\w.-]+:)?${escapedTagName}\\b[^>]*>\\s*([^<]*?)\\s*</(?:[\\w.-]+:)?${escapedTagName}>`,
      "i",
    ),
  );
  const value = match?.[1]?.trim();
  return value || null;
}

function decodeXmlEntities(value: string): string {
  return value
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, "&");
}

function readXmlAttribute(xml: string, attributeName: string): string | null {
  const match = xml.match(
    new RegExp(`\\b${attributeName}="([^"]*)"`, "i"),
  );
  return match?.[1] ?? null;
}

function readXmlBlocks(xml: string, tagName: string): string[] {
  const escapedTagName = tagName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return [...xml.matchAll(
    new RegExp(`<(?:[\\w.-]+:)?${escapedTagName}\\b[^>]*>[\\s\\S]*?</(?:[\\w.-]+:)?${escapedTagName}>`, "gi"),
  )].map((match) => match[0]);
}

export function parseConsultaResponse(response: string): ParsedConsultaResponse {
  const eventos = readXmlBlocks(response, "evento").map((eventoXml) => {
    const ocorrencias = readXmlBlocks(eventoXml, "ocorrencia").map((ocorrenciaXml) => ({
      tipo: readXmlTag(ocorrenciaXml, "tipo"),
      codigo: readXmlTag(ocorrenciaXml, "codigo"),
      descricao: decodeXmlEntities(readXmlTag(ocorrenciaXml, "descricao") ?? ""),
    }));

    return {
      id: readXmlAttribute(eventoXml, "Id"),
      cdResposta: readXmlTag(eventoXml, "cdResposta"),
      descricao: decodeXmlEntities(readXmlTag(eventoXml, "descResposta") ?? ""),
      ocorrencias,
    };
  });

  return {
    loteCdResposta: readXmlTag(response, "cdResposta"),
    eventos,
  };
}

/**
 * Retorna true quando a falha aconteceu antes de o eSocial responder.
 * Esses erros indicam indisponibilidade de rede/DNS do ambiente de execução,
 * não rejeição do XML pelo eSocial.
 */
export function isEsocialTransportError(error: unknown): boolean {
  const candidate = error as { code?: string } | null;
  const code = candidate?.code ?? "";
  const message = String(error);
  return (
    [
      "ENOTFOUND",
      "EAI_AGAIN",
      "ECONNREFUSED",
      "ECONNRESET",
      "ETIMEDOUT",
      "ENETUNREACH",
      "EHOSTUNREACH",
    ].includes(code) ||
    /\b(ENOTFOUND|EAI_AGAIN|ECONNREFUSED|ECONNRESET|ETIMEDOUT|ENETUNREACH|EHOSTUNREACH)\b/.test(message) ||
    message.includes("Timeout na comunicação com o webservice eSocial")
  );
}

export async function enviarLoteEventos(
  signedLoteXml: string,
  certInfo: CertInfo,
  ambiente: string,
): Promise<EnvioResult> {
  const url =
    ambiente === "producao" ? ENVIO_URL.producao : ENVIO_URL.homologacao;

  // Strip any leading XML declaration from the lote XML before embedding it
  // in the SOAP envelope. An XML document can only have one declaration, and
  // it must be at position 1. The outer envelope already carries its own
  // <?xml?> — a second one inside the body causes WCF InternalServiceFault:
  // "No characters can appear before the XML declaration."
  const loteXmlBody = signedLoteXml.replace(/^<\?xml[^?]*\?>\s*/i, "");

  // Namespace matches the versioned WCF service contract (v1_1_0), which is
  // the same for both the old WsdlServicoEnviarLoteEventos.svc and the new
  // simplified WsEnviarLoteEventos.svc routing alias.
  const soapBody = `<?xml version="1.0" encoding="UTF-8"?>
<soapenv:Envelope
  xmlns:soapenv="http://schemas.xmlsoap.org/soap/envelope/"
  xmlns:v1="http://www.esocial.gov.br/servicos/empregador/lote/eventos/envio/v1_1_0/">
  <soapenv:Header/>
  <soapenv:Body>
    <v1:EnviarLoteEventos>
      <v1:enviarLoteEventosWsInput>
        <eSocialEnvioLoteEventos>
${loteXmlBody}
        </eSocialEnvioLoteEventos>
      </v1:enviarLoteEventosWsInput>
    </v1:EnviarLoteEventos>
  </soapenv:Body>
</soapenv:Envelope>`;

  const response = await makeHttpsRequest(url, soapBody, ENVIO_SOAP_ACTION, certInfo);

  // O envio retorna protocoloEnvio dentro de dadosRecepcaoLote. nrRec é o
  // recibo do evento e só aparece depois da consulta do processamento.
  const protocolo = readXmlTag(response, "protocoloEnvio");
  const cdResposta = readXmlTag(response, "cdResposta");

  return { protocolo, cdResposta, response };
}

// ─── Consulta ───────────────────────────────────────────────────────────────
export interface ConsultaResult {
  status: "pendente" | "processado" | "rejeitado" | "erro";
  cdResposta: string | null;
  response: string;
  eventos: ConsultaEvento[];
}

/**
 * Consulta o status de um lote enviado pelo número de protocolo (nrRec).
 * Código eSocial: 101 = processado com sucesso, 201/401 = aguardando,
 * 4xx/5xx (outros) = rejeitado.
 */
export async function consultarLoteEventos(
  protocolo: string,
  cnpj: string,
  certInfo: CertInfo,
  ambiente: string,
): Promise<ConsultaResult> {
  const url =
    ambiente === "producao" ? CONSULTA_URL.producao : CONSULTA_URL.homologacao;

  const cleanCnpj = cnpj.replace(/\D/g, "");

  // Namespace must match the versioned prefix used by CONSULTA_SOAP_ACTION.
  const soapBody = `<?xml version="1.0" encoding="UTF-8"?>
<soapenv:Envelope
  xmlns:soapenv="http://schemas.xmlsoap.org/soap/envelope/"
  xmlns:v1="http://www.esocial.gov.br/servicos/empregador/lote/eventos/envio/consulta/retornoProcessamento/v1_1_0/">
  <soapenv:Header/>
  <soapenv:Body>
    <v1:ConsultarLoteEventos>
      <v1:consultarLoteEventosWsInput>
         <eSocial xmlns="http://www.esocial.gov.br/schema/lote/eventos/envio/consulta/retornoProcessamento/v1_0_0">
           <consultaLoteEventos>
             <protocoloEnvio>${protocolo}</protocoloEnvio>
           </consultaLoteEventos>
         </eSocial>
      </v1:consultarLoteEventosWsInput>
    </v1:ConsultarLoteEventos>
  </soapenv:Body>
</soapenv:Envelope>`;

  const response = await makeHttpsRequest(
    url,
    soapBody,
    CONSULTA_SOAP_ACTION,
    certInfo,
  );

  const parsed = parseConsultaResponse(response);
  const cdResposta = parsed.loteCdResposta;

  // The lote-level response only confirms reception/processing of the
  // envelope. Escrituração success is determined by every individual event.
  // Any event code other than 201 is a rejection and must never be shown as
  // processado, even when the lote itself has cdResposta 201.
  const hasRejectedEvent = parsed.eventos.some((evento) => evento.cdResposta !== "201");
  const status: ConsultaResult["status"] =
    parsed.eventos.length > 0
      ? (hasRejectedEvent ? "rejeitado" : "processado")
      : "pendente";

  return { status, cdResposta, response, eventos: parsed.eventos };
}
