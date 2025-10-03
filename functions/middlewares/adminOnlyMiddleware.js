const { db } = require("../firebaseAdmin");

const adminOnlyMiddleware = async (req, res, next) => {
  try {
    const userId = req.user.uid;
    const userDoc = await db.collection("Users").doc(userId).get(); 

    if (!userDoc.exists) {
      return res.status(403).json({ success: false, message: "Access denied: User not found" });
    }

    const userData = userDoc.data();
    if (userData.role === "admin" || userData.role === "superadmin") {
      // Set companyId but don't override params.companyId if it exists
      if (!req.params.companyId) {
        req.companyId = userData.companyId;
      }
      
      next(); 
    } else {
      res.status(403).json({ success: false, message: "Access denied: Admins only" });
    }
  } catch (err) {
    console.error("Error in adminOnlyMiddleware:", err);
    res.status(500).json({ success: false, message: "Error verifying admin access" });
  }
};

module.exports = adminOnlyMiddleware;