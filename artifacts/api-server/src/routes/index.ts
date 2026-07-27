import { Router, type IRouter } from "express";
import healthRouter from "./health";
import authRouter from "./auth";
import customersRouter from "./customers";
import workersRouter from "./workers";
import ordersRouter from "./orders";
import paymentsRouter from "./payments";
import dashboardRouter from "./dashboard";
import reportsRouter from "./reports";
import workerHoursRouter from "./worker_hours";
import adminRouter from "./admin";
import tafseelRouter from "./tafseel";

const router: IRouter = Router();

router.use(healthRouter);
router.use(authRouter);
router.use(customersRouter);
router.use(workersRouter);
router.use(ordersRouter);
router.use(paymentsRouter);
router.use(dashboardRouter);
router.use(reportsRouter);
router.use(workerHoursRouter);
router.use(adminRouter);
router.use(tafseelRouter);

export default router;
