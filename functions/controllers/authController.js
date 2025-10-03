const { admin, db } = require("../firebaseAdmin"); 
const bcrypt = require("bcrypt");

//Login User
exports.loginUser = async (req, res) => {
  const { employeeId, password } = req.body;
  try {
    
    const userSnapshot = await db.collection("Users")
      .where("employeeId", "==", employeeId)
      .limit(1)
      .get();
    
    if (userSnapshot.empty) {
      return res.status(404).json({
        success: false,
        message: "User not found",
      });
    }

    const userDoc = userSnapshot.docs[0];
    const userData = userDoc.data();
    

    const isPasswordValid = await bcrypt.compare(password, userData.password);
    if (!isPasswordValid) {
      return res.status(401).json({
        success: false,
        message: "Invalid password",
      });
    }

    
    const user = await admin.auth().getUser(userDoc.id);

    const customClaims = {
      user_id: userDoc.id,
      email: userData.email,
      role: userData.role || "user",
    };
    const token = await admin.auth().createCustomToken(userDoc.id, customClaims);

    await db.collection("Users").doc(userDoc.id).update({
      lastActive: new Date().toISOString(),
    });
    
    const companyId = userData.companyId;
    res.status(200).json({
      success: true,
      token,
      companyId,
      message: "User logged in successfully",
    });
  } catch (err) {
    console.error("Login error:", err);
    res.status(500).json({
      success: false,
      message: err.message,
    });
  }
};


// Logout a user
exports.logoutUser = async (req, res) => {
  const { uid } = req.user; 
  try {
    
    await admin.auth().revokeRefreshTokens(uid);

    res.status(200).json({
      success: true,
      message: "User logged out successfully",
    });
  } catch (err) {
    res.status(500).json({
      success: false,
      message: "Error logging out user",
    });
  }
};

// Get user details
exports.getUser = async (req, res) => {
  const { uid } = req.user;
  try {
    const userDoc = await db.collection("Users").doc(uid).get();
    if (!userDoc.exists) {
      return res.status(404).json({
        success: false,
        message: "User not found",
      });
    }

    res.status(200).json({
      success: true,
      user: userDoc.data(),
      message: "User fetched successfully",
    });
  } catch (err) {
    res.status(500).json({
      success: false,
      message: err.message,
    });
  }
};

// Make a user an admin
exports.makeAdmin = async (req, res) => {
  try {
    const { userId } = req.body;

    if (!userId) {
      return res.status(400).json({ success: false, message: "User ID is required" });
    }

    // Update the user's role to "admin"
    await admin.auth().setCustomUserClaims(userId, { role: "admin" });

    res.status(200).json({ success: true, message: "User promoted to admin successfully" });
  } catch (err) {
    console.error("Error in makeAdmin:", err.message);
    res.status(500).json({ success: false, message: "Failed to promote user to admin" });
  }
};

exports.verifyRole = async (req, res) => {
  try {
    const token = req.headers.authorization?.split(" ")[1];
    if (!token) {
      return res.status(401).json({ success: false, message: "Unauthorized: No token provided" });
    }

    const decodedToken = await admin.auth().verifyIdToken(token);
    console.log("Decoded Token in verifyRole:", decodedToken); // Debugging log
    res.status(200).json({ success: true, role: decodedToken.role });
  } catch (err) {
    console.error("Error verifying role:", err.message);
    res.status(401).json({ success: false, message: "Unauthorized: Invalid token" });
  }
};