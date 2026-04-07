import express from "express"
import { authmiddleware } from "../middleware/auth.middleware.js"
import { authorized } from "../middleware/role.middleware.js"
import { createListing, getAllListing, getListingsByMandiId, getListingBySellerId, updateListing, deleteListing } from "../controller/listing.controller.js"

const router = express.Router()

router.post("/create", authmiddleware, authorized("Mandi", "Seller"), createListing)
router.get("/getlist", authmiddleware, authorized("Mandi", "Seller"), getAllListing)
router.get("/mandi/:mandiId", authmiddleware, getListingsByMandiId)
router.get("/seller/:sellerId", authmiddleware, getListingBySellerId)
router.put("/update/:id", authmiddleware, authorized("Mandi", "Seller"), updateListing)
router.delete("/delete/:id", authmiddleware, authorized("Mandi", "Seller"), deleteListing)

export default router