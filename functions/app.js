const express = require("express");
const dotenv = require("dotenv");
const cors = require("cors");
const authRouter = require("./routes/authRoutes");
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const { body, validationResult } = require('express-validator');

const attendanceRouter = require("./routes/attendanceRoutes");
const adminRouter = require("./routes/adminRoutes");
const leaveRouter = require("./routes/leaveRoutes");
const companyRoutes = require("./routes/companyRoutes");
const userRouter = require("./routes/userRoutes");
const reportRoutes = require("./routes/reportRoutes");



const emailSettingsRoutes = require('./routes/emailSettingsRoutes');
dotenv.config({ path: "./config/config.env" });
const app = express();

app.use(cors({
  origin: true, 
  methods: ["GET", "POST", "PUT", "DELETE"], 
  credentials: true, 
}));

app.use(express.json({ limit: '10mb' })); 

app.use(helmet());

const limiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 100 // limit each IP to 100 requests per windowMs
});
app.use(limiter);

app.use("/v1/auth", authRouter);

app.use("/v1/leaves", leaveRouter);
app.use("/v1/attendance", attendanceRouter);
app.use("/v1/admin", adminRouter);
app.use("/v1/companies", companyRoutes);
app.use("/v1/users", userRouter);
app.use("/v1/reports", reportRoutes);


app.use('/v1/email-settings', emailSettingsRoutes);


module.exports = app;