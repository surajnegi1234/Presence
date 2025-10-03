const express = require("express");
const {authMiddleware} = require("../middlewares/authMiddleware");

const { registerUser, loginUser, logoutUser, makeAdmin, verifyRole } = require("../controllers/authController");


const router = express.Router();

router.post("/register", registerUser);
router.post("/login", loginUser);
router.post("/logout", authMiddleware, logoutUser);
router.post("/make-admin", authMiddleware, makeAdmin); 
router.get("/verify-role", authMiddleware, verifyRole); 

module.exports = router;
