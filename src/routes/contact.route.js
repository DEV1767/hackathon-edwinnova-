import express from "express";
import { authmiddleware } from "../middleware/auth.middleware.js";
import { createContactMessage, getMyContactMessages } from "../controller/contact.controller.js";

const router = express.Router();

router.post("/", authmiddleware, createContactMessage);
router.get("/", authmiddleware, getMyContactMessages);

export default router;
