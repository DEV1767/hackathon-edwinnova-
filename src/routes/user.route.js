import express from "express"
import { getUser, getUserById, updateUser,getUserByrole } from "../controller/user.controller.js"
import { authmiddleware } from "../middleware/auth.middleware.js"
import { validate } from "../middleware/validate.js"
import { updateUserValidate } from "../validators/joi.validate.js"

const router = express.Router()

router.get("/me", authmiddleware, getUser)
router.get("/:id", authmiddleware, getUserById)
router.put("/update", authmiddleware, validate(updateUserValidate), updateUser)
router.get("/role/:role",authmiddleware,getUserByrole)


export default router