const { db } = require("../firebaseAdmin");

const updateLastActiveMiddleware = async (req, res, next) => {
  try {
    const userId = req.user.uid; 
    await db.collection("Users").doc(userId).update({
      lastActive: new Date().toISOString(),
    });
    next(); 
  } catch (err) {
    console.error("Error updating lastActive:", err.message);
    res.status(500).json({
      success: false,
      message: "Failed to update lastActive",
    });
  }
};

module.exports = updateLastActiveMiddleware;