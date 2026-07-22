import { Router, type IRouter } from "express";
import healthRouter from "./health";
import certificatesRouter from "./certificates";
import clientesRouter from "./clientes";
import employeesRouter from "./employees";
import transmissionsRouter from "./transmissions";
import dashboardRouter from "./dashboard";
import processFormsRouter from "./process-forms.js";
import authRouter from "./auth.js";
import usersRouter from "./users.js";
import adminClientesRouter from "./admin-clientes.js";
import settingsRouter from "./settings.js";
import relatorioRouter from "./relatorio.js";

const router: IRouter = Router();

router.use(authRouter);
router.use(usersRouter);
router.use(healthRouter);
router.use(certificatesRouter);
router.use(clientesRouter);
router.use(employeesRouter);
router.use(transmissionsRouter);
router.use(dashboardRouter);
router.use(processFormsRouter);
router.use(adminClientesRouter);
router.use(settingsRouter);
router.use(relatorioRouter);

export default router;
