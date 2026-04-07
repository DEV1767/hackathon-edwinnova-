import mongoose from "mongoose";
import dotenv from "dotenv"
dotenv.config()

const URL = process.env.MONGO_URL

export const connect_db = async (req, res) => {
    try {
        if (!URL) {
            console.log(error)
            return res.status(400).json({
                message: "URL not found"
            })
        }
        await mongoose.connect(URL)
        console.log("Database is connected")
    } catch (error) {
        console.log("Something error Occured", error)
        process.exit(1)
    }
}


