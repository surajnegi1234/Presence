const express = require("express");
const { checkIn, checkOut ,getRegularHistory,getAttendanceStatus} = require("../controllers/attendanceController");
const { authMiddleware } = require("../middlewares/authMiddleware");

const router = express.Router();

// Route for Check In
router.post("/check-in", authMiddleware, checkIn);

// Route for Check Out
router.post("/check-out", authMiddleware, checkOut);
router.get("/continuous-history", authMiddleware, getRegularHistory);

router.get("/status", authMiddleware, getAttendanceStatus);
module.exports = router;