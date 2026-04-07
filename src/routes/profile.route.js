import express from "express";
import { authmiddleware } from "../middleware/auth.middleware.js";
import { validate } from "../middleware/validate.js";
import { updateUserValidate } from "../validators/joi.validate.js";
import { getProfile, updateProfile } from "../controller/profile.controller.js";

const router = express.Router();

router.get("/", authmiddleware, getProfile);
router.put("/", authmiddleware, validate(updateUserValidate), updateProfile);

export default router;
