const express = require("express");
const { applyLeave,applyForLeave, getLeaveRequests, updateLeaveStatus ,addLeaveType,getLeaveTypes,updateLeaveType,deleteLeaveType,getUserLeaveHistory,validateLeaveRequest} = require("../controllers/leaveController");
const {authMiddleware,userOnlyMiddleware,superadminOnlyMiddleware} = require("../middlewares/authMiddleware");

const router = express.Router();

router.post("/apply", authMiddleware, applyForLeave);
router.get("/", authMiddleware, getLeaveRequests);
router.put("/:id", authMiddleware, updateLeaveStatus);


// // Admin route for managing leave types
router.post("/types", authMiddleware, superadminOnlyMiddleware, addLeaveType);
 router.get("/types/:companyId", authMiddleware,  getLeaveTypes);

router.put("/types/:companyId/:leaveTypeId", authMiddleware, superadminOnlyMiddleware, updateLeaveType);
router.delete("/types/:companyId/:leaveTypeId", authMiddleware, superadminOnlyMiddleware, deleteLeaveType);

router.get("/user-history", authMiddleware, getUserLeaveHistory);

router.post("/validate", authMiddleware, validateLeaveRequest);


module.exports = router;