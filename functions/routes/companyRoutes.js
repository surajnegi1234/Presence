const express = require("express");
const { getAllCompanies, createCompany, getCompanyDashboardData,updateCompany,softDeleteCompany } = require("../controllers/companyController");
const { createUserForCompany } = require("../controllers/userController");
const { authMiddleware, superadminOnlyMiddleware } = require("../middlewares/authMiddleware");
const router = express.Router();

router.get("/", authMiddleware, superadminOnlyMiddleware, getAllCompanies);
router.post("/create-user", authMiddleware, superadminOnlyMiddleware, createUserForCompany);

router.post("/superadmin/create-company", authMiddleware, superadminOnlyMiddleware, createCompany);

// Route to fetch company dashboard data
router.get("/:companyId/dashboard", authMiddleware, getCompanyDashboardData);
router.put("/:companyId", authMiddleware, superadminOnlyMiddleware, updateCompany);
router.put("/:companyId/delete", authMiddleware, superadminOnlyMiddleware, softDeleteCompany);

module.exports = router;