const express = require("express");
const { getReportSummary, getCompanyUsers } = require("../controllers/reportController");
const { authMiddleware, superadminOnlyMiddleware } = require("../middlewares/authMiddleware");

const router = express.Router();

router.get("/summary", authMiddleware, superadminOnlyMiddleware, getReportSummary);
router.get("/company-users", authMiddleware, superadminOnlyMiddleware, getCompanyUsers);

module.exports = router;