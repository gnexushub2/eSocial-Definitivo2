import { useState, useEffect } from "react";

export interface IbgeEstado {
  id: number;
  nome: string;
  sigla: string;
}

export interface IbgeMunicipio {
  id: number; // código IBGE de 7 dígitos
  nome: string;
}

export function useIbgeEstados() {
  const [estados, setEstados] = useState<IbgeEstado[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    setLoading(true);
    fetch("https://servicodados.ibge.gov.br/api/v1/localidades/estados?orderBy=nome")
      .then((r) => r.json())
      .then((data: IbgeEstado[]) => setEstados(data))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  return { estados, loading };
}

export function useIbgeMunicipios(uf: string) {
  const [municipios, setMunicipios] = useState<IbgeMunicipio[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!uf) {
      setMunicipios([]);
      return;
    }
    setLoading(true);
    fetch(
      `https://servicodados.ibge.gov.br/api/v1/localidades/estados/${uf}/municipios?orderBy=nome`
    )
      .then((r) => r.json())
      .then((data: IbgeMunicipio[]) => setMunicipios(data))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [uf]);

  return { municipios, loading };
}
