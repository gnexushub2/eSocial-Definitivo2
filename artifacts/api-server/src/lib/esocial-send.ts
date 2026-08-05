import * as https from "https";
import forge from "node-forge";
import { SignedXml } from "xml-crypto";

// ─── eSocial webservice endpoints ──────────────────────────────────────────
const ENVIO_URL = {
  producao:
    "https://webservices.esocial.gov.br/servicos/empregador/lote/eventos/envio/v1_1_0/WsdlServicoEnviarLoteEventos.svc",
  homologacao:
    "https://webservices.producaorestrita.esocial.gov.br/servicos/empregador/lote/eventos/envio/v1_1_0/WsdlServicoEnviarLoteEventos.svc",
};

const CONSULTA_URL = {
  producao:
    "https://webservices.esocial.gov.br/servicos/empregador/lote/eventos/consulta/v1_0_0/WsdlServicoConsultarLoteEventos.svc",
  homologacao:
    "https://webservices.producaorestrita.esocial.gov.br/servicos/empregador/lote/eventos/consulta/v1_0_0/WsdlServicoConsultarLoteEventos.svc",
};

const ENVIO_SOAP_ACTION =
  "http://www.esocial.gov.br/servicos/empregador/lote/eventos/envio/v1_1_0/ServicoEnviarLoteEventos/EnviarLoteEventos";
const CONSULTA_SOAP_ACTION =
  "http://www.esocial.gov.br/servicos/empregador/lote/eventos/consulta/v1_0_0/ServicoConsultarLoteEventos/ConsultarLoteEventos";

// ─── Certificate loading ────────────────────────────────────────────────────
export interface CertInfo {
  privateKeyPem: string;
  certPem: string;
  pfxBuffer: Buffer;
  passphrase: string;
}

export function loadCert(pfxBase64: string, password: string): CertInfo {
  const pfxBuffer = Buffer.from(pfxBase64, "base64");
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
    throw new Error(
      "Certificado inválido: chave privada ou certificado não encontrado no .pfx",
    );
  }

  return {
    privateKeyPem: forge.pki.privateKeyToPem(privateKey as forge.pki.rsa.PrivateKey),
    certPem: forge.pki.certificateToPem(cert),
    pfxBuffer,
    passphrase: password,
  };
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

  const sig = new SignedXml({
    privateKey: certInfo.privateKeyPem,
    signatureAlgorithm: "http://www.w3.org/2001/04/xmldsig-more#rsa-sha256",
    canonicalizationAlgorithm: "http://www.w3.org/2001/10/xml-exc-c14n#",
  });

  sig.getKeyInfoContent = () =>
    `<X509Data><X509Certificate>${certBase64}</X509Certificate></X509Data>`;

  sig.addReference({
    xpath: `//*[@Id='${eventId}']`,
    transforms: [
      "http://www.w3.org/2000/09/xmldsig#enveloped-signature",
      "http://www.w3.org/2001/10/xml-exc-c14n#",
    ],
    digestAlgorithm: "http://www.w3.org/2001/04/xmlenc#sha256",
    uri: `#${eventId}`,
    isEmptyUri: false,
  });

  sig.computeSignature(innerEventXml, {
    location: { reference: `//*[@Id='${eventId}']`, action: "append" },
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
  return new Promise((resolve, reject) => {
    const urlObj = new URL(url);

    const options: https.RequestOptions = {
      hostname: urlObj.hostname,
      port: urlObj.port ? Number(urlObj.port) : 443,
      path: urlObj.pathname + urlObj.search,
      method: "POST",
      headers: {
        "Content-Type": "text/xml;charset=UTF-8",
        SOAPAction: `"${soapAction}"`,
        "Content-Length": Buffer.byteLength(body, "utf8"),
      },
      pfx: certInfo.pfxBuffer,
      passphrase: certInfo.passphrase,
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

export async function enviarLoteEventos(
  signedLoteXml: string,
  certInfo: CertInfo,
  ambiente: string,
): Promise<EnvioResult> {
  const url =
    ambiente === "producao" ? ENVIO_URL.producao : ENVIO_URL.homologacao;

  const soapBody = `<?xml version="1.0" encoding="UTF-8"?>
<soapenv:Envelope
  xmlns:soapenv="http://schemas.xmlsoap.org/soap/envelope/"
  xmlns:v1="http://www.esocial.gov.br/servicos/empregador/lote/eventos/envio/v1_1_0/">
  <soapenv:Header/>
  <soapenv:Body>
    <v1:EnviarLoteEventos>
      <v1:enviarLoteEventosWsInput>
        <eSocialEnvioLoteEventos>
${signedLoteXml}
        </eSocialEnvioLoteEventos>
      </v1:enviarLoteEventosWsInput>
    </v1:EnviarLoteEventos>
  </soapenv:Body>
</soapenv:Envelope>`;

  const response = await makeHttpsRequest(url, soapBody, ENVIO_SOAP_ACTION, certInfo);

  const protocolMatch = response.match(/<nrRec>([^<]+)<\/nrRec>/);
  const protocolo = protocolMatch ? protocolMatch[1].trim() : null;

  const cdMatch = response.match(/<cdResposta>([^<]+)<\/cdResposta>/);
  const cdResposta = cdMatch ? cdMatch[1].trim() : null;

  return { protocolo, cdResposta, response };
}

// ─── Consulta ───────────────────────────────────────────────────────────────
export interface ConsultaResult {
  status: "pendente" | "processado" | "rejeitado" | "erro";
  cdResposta: string | null;
  response: string;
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

  const soapBody = `<?xml version="1.0" encoding="UTF-8"?>
<soapenv:Envelope
  xmlns:soapenv="http://schemas.xmlsoap.org/soap/envelope/"
  xmlns:v1="http://www.esocial.gov.br/servicos/empregador/lote/eventos/consulta/v1_0_0/">
  <soapenv:Header/>
  <soapenv:Body>
    <v1:ConsultarLoteEventos>
      <v1:consultarLoteEventosWsInput>
        <eSocialConsulta xmlns="http://www.esocial.gov.br/schema/lote/eventos/consulta/v01_01_00">
          <download>
            <ideEmpregador>
              <tpInsc>1</tpInsc>
              <nrInsc>${cleanCnpj}</nrInsc>
            </ideEmpregador>
            <solicDownloadEvtsPorNrRec>
              <nrRec>${protocolo}</nrRec>
            </solicDownloadEvtsPorNrRec>
          </download>
        </eSocialConsulta>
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

  const cdMatch = response.match(/<cdResposta>([^<]+)<\/cdResposta>/);
  const cdResposta = cdMatch ? cdMatch[1].trim() : null;

  let status: ConsultaResult["status"];
  if (cdResposta === "101") {
    status = "processado";
  } else if (cdResposta === "201" || cdResposta === "401") {
    status = "pendente";
  } else if (cdResposta && (cdResposta.startsWith("4") || cdResposta.startsWith("5"))) {
    status = "rejeitado";
  } else {
    status = "pendente";
  }

  return { status, cdResposta, response };
}
