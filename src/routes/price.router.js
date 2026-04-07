import express from "express"
import { getPriceHistory, getPriceInsights } from "../controller/price.controller.js"
const router = express.Router()

router.get('/history/:mandiId/:fishName', getPriceHistory);
router.get('/insights/:mandiId/:fishName', getPriceInsights);

export default router