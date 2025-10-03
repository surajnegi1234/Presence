const express = require("express");
const {
  getContinuousAttendanceReport,
  generateExcelReport,
  getDashboardStats,
  getAttendanceTrend,
  getUserStats,
  getUsers,
  getUserGrowthData,
  getUserActivityData,
  getUsersForRoleManagement,
  promoteToAdmin ,
  

} = require("../controllers/adminController");
const {authMiddleware} = require("../middlewares/authMiddleware");
const adminOnlyMiddleware= require("../middlewares/adminOnlyMiddleware");
const updateLastActiveMiddleware = require("../middlewares/updateLastActiveMiddleware");

const router = express.Router();

router.get(
    "/continuous-attendance-report",
  authMiddleware,
  updateLastActiveMiddleware,
  adminOnlyMiddleware,
  getContinuousAttendanceReport
);
router.get(
  "/generate-excel",
  authMiddleware,
  
  adminOnlyMiddleware,
  updateLastActiveMiddleware,
  generateExcelReport
);
router.get(
  "/dashboard-stats",
  authMiddleware,
  adminOnlyMiddleware,
  updateLastActiveMiddleware,
  getDashboardStats
);
router.get(
  "/attendance-trend",
  authMiddleware,
  adminOnlyMiddleware,

  updateLastActiveMiddleware,
  getAttendanceTrend
);
router.get(
  "/user-stats",
  authMiddleware,
  adminOnlyMiddleware,
  updateLastActiveMiddleware,
  
  getUserStats
);
router.get(
  "/users",
  authMiddleware,
  adminOnlyMiddleware,
  updateLastActiveMiddleware,
  getUsers
);

router.get("/role-management", authMiddleware, adminOnlyMiddleware, getUsersForRoleManagement);
router.put("/users/:userId/promote", authMiddleware, adminOnlyMiddleware, promoteToAdmin);


router.get("/user-growth", authMiddleware,adminOnlyMiddleware,
  updateLastActiveMiddleware, getUserGrowthData);

router.get("/user-activity", authMiddleware,adminOnlyMiddleware,
  updateLastActiveMiddleware,getUserActivityData);




  //email settings routes
  // Get email settings for a company

module.exports = router;