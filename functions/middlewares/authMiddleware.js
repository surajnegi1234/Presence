const admin = require("firebase-admin");
const { db } = require("../firebaseAdmin");

const authMiddleware = async (req, res, next) => {
  const authHeader = req.headers.authorization;
  const token = authHeader?.split(" ")[1];
  if (!token) {
    return res.status(401).json({
      success: false,
      message: "Unauthorized: No token provided",
    });
  }

  try {
    const decodedToken = await admin.auth().verifyIdToken(token);
    // req.user = decodedToken;
    // Fetch user profile from Firestore to get companyId and role
    const userId = decodedToken.uid;
    const userDoc = await db.collection("Users").doc(userId).get();
    if (!userDoc.exists) {
      return res.status(403).json({ success: false, message: "User profile not found" });
    }
    const userData = userDoc.data();
    req.user = {
      ...decodedToken,
      companyId: userData.companyId,
      role: userData.role,
      name: userData.name || decodedToken.name,
      email: userData.email || decodedToken.email
    };
    next();
  } catch (err) {
    console.error("Error verifying token or fetching user profile:", err.message);
    res.status(401).json({
      success: false,
      message: "Unauthorized: Invalid token or user profile",
    });
  }
};

const userOnlyMiddleware = (req, res, next) => {
  if (req.user.role !== "user") {
    return res.status(403).json({
      success: false,
      message: "Forbidden: Access restricted to users",
    });
  }
  next();
};

const superadminOnlyMiddleware = (req, res, next) => {
  if (req.user.role !== "Superadmin") {
    return res.status(403).json({
      success: false,
      message: "Forbidden: Access restricted to Superadmin",
    });
  }
  if (!req.user || !req.user.uid) {
    return res.status(401).json({ success: false, message: "Unauthorized: No user info" });
  }
  next();
};

module.exports = { authMiddleware,userOnlyMiddleware, superadminOnlyMiddleware };