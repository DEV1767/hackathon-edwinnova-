import { connect_db } from "./src/models/db.connect.js";
import app from "./app.js";
import { connectRedis } from "./src/config/redis.js";
import dotenv from "dotenv";


dotenv.config();

const PORT = process.env.PORT || 8000;

const startserver = async () => {
    try {
        await connect_db();
        await connectRedis();

        app.listen(PORT, () => {
            console.log(`🚀 Server running on port http://localhost:${PORT}`);
        });
        
    } catch (error) {
        console.log(error);
        process.exit(1);
    }
};

startserver();