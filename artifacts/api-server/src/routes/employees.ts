import { Router } from "express";
import { db, employeesTable } from "@workspace/db";
import { eq } from "drizzle-orm";
import {
  CreateEmployeeBody,
  UpdateEmployeeBody,
  UpdateEmployeeParams,
  GetEmployeeParams,
  DeleteEmployeeParams,
  ImportEmployeesBody,
} from "@workspace/api-zod";

const router = Router();

function formatEmployee(emp: typeof employeesTable.$inferSelect) {
  return {
    id: emp.id,
    cliente: emp.cliente ?? null,
    nome: emp.nome,
    cpf: emp.cpf,
    matricula: emp.matricula,
    dataAdmissao: emp.dataAdmissao,
    dataDesligamento: emp.dataDesligamento,
    motivoDesligamento: emp.motivoDesligamento,
    cargo: emp.cargo,
    salario: Number(emp.salario),
    avisosPrevios: emp.avisosPrevios ?? null,
    fgtsValor: emp.fgtsValor != null ? Number(emp.fgtsValor) : null,
    fgtsMes: emp.fgtsMes ?? null,
    transmissionId: emp.transmissionId ?? null,
    createdAt: emp.createdAt.toISOString(),
  };
}

router.get("/employees", async (req, res): Promise<void> => {
  const { cliente } = req.query as { cliente?: string };
  let query = db.select().from(employeesTable).$dynamic();
  if (cliente) {
    query = query.where(eq(employeesTable.cliente, cliente));
  }
  const employees = await query.orderBy(employeesTable.createdAt);
  res.json(employees.map(formatEmployee));
});

router.post("/employees", async (req, res): Promise<void> => {
  const parsed = CreateEmployeeBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const [emp] = await db
    .insert(employeesTable)
    .values({
      cliente: parsed.data.cliente ?? null,
      nome: parsed.data.nome,
      cpf: parsed.data.cpf,
      matricula: parsed.data.matricula,
      dataAdmissao: parsed.data.dataAdmissao,
      dataDesligamento: parsed.data.dataDesligamento,
      motivoDesligamento: parsed.data.motivoDesligamento,
      cargo: parsed.data.cargo,
      salario: String(parsed.data.salario),
      avisosPrevios: parsed.data.avisosPrevios ?? null,
      fgtsValor: parsed.data.fgtsValor != null ? String(parsed.data.fgtsValor) : null,
      fgtsMes: parsed.data.fgtsMes ?? null,
    })
    .returning();
  res.status(201).json(formatEmployee(emp));
});

router.post("/employees/import", async (req, res): Promise<void> => {
  const parsed = ImportEmployeesBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const { cliente, rows } = parsed.data as { cliente: string; rows: Record<string, unknown>[] };
  const errors: { row: number; message: string }[] = [];
  const employees: ReturnType<typeof formatEmployee>[] = [];

  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    try {
      const nome = String(row["nome"] ?? row["Nome"] ?? "").trim();
      const cpf = String(row["cpf"] ?? row["CPF"] ?? "").trim();
      const matricula = String(row["matricula"] ?? row["Matrícula"] ?? row["Matricula"] ?? "").trim();
      const dataAdmissao = String(row["data_admissao"] ?? row["dataAdmissao"] ?? row["Data Admissão"] ?? "").trim();
      const dataDesligamento = String(row["data_desligamento"] ?? row["dataDesligamento"] ?? row["Data Desligamento"] ?? "").trim();
      const motivoDesligamento = String(row["motivo_desligamento"] ?? row["motivoDesligamento"] ?? row["Motivo"] ?? "").trim();
      const cargo = String(row["cargo"] ?? row["Cargo"] ?? "").trim();
      const salario = parseFloat(String(row["salario"] ?? row["Salário"] ?? row["Salario"] ?? "0").replace(",", "."));

      if (!nome || !cpf || !matricula || !dataAdmissao || !dataDesligamento || !motivoDesligamento || !cargo) {
        errors.push({ row: i + 2, message: "Campos obrigatórios ausentes" });
        continue;
      }

      const [emp] = await db.insert(employeesTable).values({
        cliente: cliente ?? null,
        nome,
        cpf,
        matricula,
        dataAdmissao,
        dataDesligamento,
        motivoDesligamento,
        cargo,
        salario: String(salario),
        fgtsValor: row["fgts_valor"] != null ? String(row["fgts_valor"]) : null,
        fgtsMes: row["fgts_mes"] != null ? String(row["fgts_mes"]) : null,
      }).returning();

      employees.push(formatEmployee(emp));
    } catch (err) {
      errors.push({ row: i + 2, message: String(err) });
    }
  }

  res.json({ imported: employees.length, errors, employees });
});

router.get("/employees/:id", async (req, res): Promise<void> => {
  const params = GetEmployeeParams.safeParse({ id: Number(req.params.id) });
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const [emp] = await db.select().from(employeesTable).where(eq(employeesTable.id, params.data.id));
  if (!emp) {
    res.status(404).json({ error: "Funcionário não encontrado" });
    return;
  }
  res.json(formatEmployee(emp));
});

router.patch("/employees/:id", async (req, res): Promise<void> => {
  const params = UpdateEmployeeParams.safeParse({ id: Number(req.params.id) });
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const parsed = UpdateEmployeeBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const updateData: Partial<typeof employeesTable.$inferInsert> = {};
  const d = parsed.data;
  if (d.cliente !== undefined) updateData.cliente = d.cliente;
  if (d.nome !== undefined) updateData.nome = d.nome;
  if (d.cpf !== undefined) updateData.cpf = d.cpf;
  if (d.matricula !== undefined) updateData.matricula = d.matricula;
  if (d.dataAdmissao !== undefined) updateData.dataAdmissao = d.dataAdmissao;
  if (d.dataDesligamento !== undefined) updateData.dataDesligamento = d.dataDesligamento;
  if (d.motivoDesligamento !== undefined) updateData.motivoDesligamento = d.motivoDesligamento;
  if (d.cargo !== undefined) updateData.cargo = d.cargo;
  if (d.salario !== undefined) updateData.salario = String(d.salario);
  if (d.avisosPrevios !== undefined) updateData.avisosPrevios = d.avisosPrevios;
  if (d.fgtsValor !== undefined) updateData.fgtsValor = d.fgtsValor != null ? String(d.fgtsValor) : null;
  if (d.fgtsMes !== undefined) updateData.fgtsMes = d.fgtsMes;

  const [emp] = await db
    .update(employeesTable)
    .set(updateData)
    .where(eq(employeesTable.id, params.data.id))
    .returning();
  if (!emp) {
    res.status(404).json({ error: "Funcionário não encontrado" });
    return;
  }
  res.json(formatEmployee(emp));
});

router.delete("/employees/:id", async (req, res): Promise<void> => {
  const params = DeleteEmployeeParams.safeParse({ id: Number(req.params.id) });
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  await db.delete(employeesTable).where(eq(employeesTable.id, params.data.id));
  res.sendStatus(204);
});

export default router;
