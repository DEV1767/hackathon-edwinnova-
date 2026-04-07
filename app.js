import express from "express";
import cookieParser from "cookie-parser";
import cors from "cors";
import path from "path";
import { fileURLToPath } from "url";

// Existing routes
import authRoutes from "./src/routes/auth.route.js";
import userRoutes from "./src/routes/user.route.js";
import listingRoutes from "./src/routes/listing.route.js";
import shopRoutes from "./src/routes/shop.route.js";
import profileRoutes from "./src/routes/profile.route.js";
import contactRoutes from "./src/routes/contact.route.js";

// Arowana admin routes
import fishRoutes from "./src/routes/fish.routes.js";
import upcomingFishRoutes from "./src/routes/upcomming.fish.route.js";
import orderRoutes from "./src/routes/order.route.js";
import buyerRoutes from "./src/routes/buyer.route.js";
import paymentRoutes from "./src/routes/payments.route.js";
import analyticsRoutes from "./src/routes/analytics.route.js";
import notificationRoutes from "./src/routes/notification.route.js";
import settingsRoutes from "./src/routes/settings.routes.js";
import uploadsRoutes from "./src/routes/uploads.route.js";

const app = express();
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Respect x-forwarded-* headers when running behind Render/Netlify proxies.
app.set("trust proxy", 1);

app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());
app.use(cors({
    origin: function (origin, callback) {
        const allowedOrigins = [
            "http://localhost:5500",
            "https://arowanaa.netlify.app"
        ];
        if (!origin || allowedOrigins.includes(origin)) {
            callback(null, true);
        } else {
            callback(new Error("Not allowed by CORS"));
        }
    },
    credentials: true,
    methods: ["GET", "POST", "PUT", "DELETE", "PATCH"]
}));
app.use("/uploads", express.static(path.join(__dirname, "uploads")));

app.get("/health", (req, res) => {
    res.status(200).json({ status: "OK", message: "Server started" });
});

// Existing routes
app.use("/v1/api/auth", authRoutes);
app.use("/v1/api/user", userRoutes);
app.use("/v1/api/list", listingRoutes);
app.use("/v1/api/profile", profileRoutes);
app.use("/v1/api/contact", contactRoutes);
app.use("/api/shops", shopRoutes);

// Arowana admin routes
app.use("/api/fish", fishRoutes);
app.use("/api/upcoming-fish", upcomingFishRoutes);
app.use("/api/orders", orderRoutes);
app.use("/api/buyers", buyerRoutes);
app.use("/api/payments", paymentRoutes);
app.use("/api/analytics", analyticsRoutes);
app.use("/api/notifications", notificationRoutes);
app.use("/api/settings", settingsRoutes);
app.use("/api/uploads", uploadsRoutes);

// Frontend compatibility aliases
app.use("/v1/api/fish", fishRoutes);
app.use("/v1/api/upcoming-fish", upcomingFishRoutes);
app.use("/v1/api/orders", orderRoutes);
app.use("/v1/api/buyers", buyerRoutes);
app.use("/v1/api/payments", paymentRoutes);
app.use("/v1/api/analytics", analyticsRoutes);
app.use("/v1/api/notifications", notificationRoutes);
app.use("/v1/api/settings", settingsRoutes);
app.use("/v1/api/uploads", uploadsRoutes);

export default app;