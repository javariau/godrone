// server.js
import dotenv from "dotenv";
import app from "./src/app.js";

dotenv.config();

const PORT = process.env.PORT || 5000;

// 0.0.0.0 mengizinkan akses dari perangkat lain di jaringan lokal (LAN/Wi-Fi)
app.listen(PORT, "0.0.0.0", () => {
  console.log(`Server FoodDrone berjalan di http://0.0.0:${PORT}`);
});
