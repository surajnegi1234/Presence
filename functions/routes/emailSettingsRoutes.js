const express = require("express");
const{getEmailSettings,
  updateEmailSettings 

} = require("../controllers/emailSettingsController");
const { authMiddleware } = require("../middlewares/authMiddleware");
const adminOnlyMiddleware = require("../middlewares/adminOnlyMiddleware");

const router = express.Router();

router.get('/:companyId', authMiddleware, adminOnlyMiddleware, getEmailSettings);

// Update email settings for a company
router.post('/:companyId', authMiddleware, adminOnlyMiddleware, updateEmailSettings);

module.exports = router;