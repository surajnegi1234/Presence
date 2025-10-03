const express = require("express");
const { createHardcodedSuperadmin, getUsersByCompany, getUserById,updateUser,softDeleteUser} = require("../controllers/userController");
const { authMiddleware ,superadminOnlyMiddleware } = require("../middlewares/authMiddleware");
const adminOnlyMiddleware = require("../middlewares/adminOnlyMiddleware");
const router = express.Router();


router.get("/", authMiddleware, superadminOnlyMiddleware, getUsersByCompany);


router.post("/create-hardcoded-superadmin", createHardcodedSuperadmin);



router.put("/:userId", authMiddleware,superadminOnlyMiddleware, updateUser);
router.put("/:userId/delete", authMiddleware, superadminOnlyMiddleware, softDeleteUser);


router.get("/:userId", getUserById);





module.exports = router;