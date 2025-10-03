const { admin, db } = require("../firebaseAdmin");
const bcrypt = require("bcrypt");

exports.createUserForCompany = async (req, res) => {
  const { name, email, employeeId, phoneNumber, address, role, password, companyId } = req.body;

  // Validation
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!name || !email || !employeeId || !phoneNumber || !address || !role || !password || !companyId) {
    return res.status(400).json({
      success: false, 
      message: "All fields are required.",
    });
  }
  if (!name.trim() || name.length < 2 || name.length > 100) {
    return res.status(400).json({ success: false, message: "Name must be 2-100 characters and not just spaces." });
  }
  if (!emailRegex.test(email)) {
    return res.status(400).json({ success: false, message: "Please enter a valid email address." });
  }
  if (!/^[A-Za-z0-9]+$/.test(employeeId)) {
    return res.status(400).json({ success: false, message: "Employee ID must be alphanumeric and have no spaces." });
  }
  if (!/^\d{7,15}$/.test(phoneNumber)) {
    return res.status(400).json({ success: false, message: "Please enter a valid phone number (7-15 digits)." });
  }
  if (!address.trim() || address.length < 5 || address.length > 200) {
    return res.status(400).json({ success: false, message: "Address must be 5-200 characters and not just spaces." });
  }
  if (!["user", "admin"].includes(role.toLowerCase())) {
    return res.status(400).json({ success: false, message: "Role must be 'user' or 'admin'." });
  }
  if (password.length < 8 || !/\d/.test(password) || !/[A-Za-z]/.test(password)) {
    return res.status(400).json({ success: false, message: "Password must be at least 8 characters and contain letters and numbers." });
  }

  try {
    const hashedPassword = await bcrypt.hash(password, 10);
    const userRecord = await admin.auth().createUser({
      email,
      password,
      displayName: name,
    });

    
    const userRef = db.collection("Users").doc(userRecord.uid);
    await userRef.set({
      name,
      email,
      employeeId,
      phoneNumber,
      address,
      role: role.toLowerCase(), 
      password: hashedPassword,
      companyId, 
      createdAt: admin.firestore.FieldValue.serverTimestamp(),
    });

    res.status(201).json({
      success: true,
      message: "User added successfully.",
    });
  } catch (err) {
    console.error("Error adding user:", err.message);
    // Firebase Auth duplicate email error code
    if (err.code === "auth/email-already-exists") {
      return res.status(400).json({
        success: false,
        message: "A user with this email already exists.",
      });
    }
    res.status(500).json({
      success: false,
      message: "Failed to add user.",
    });
  }
};

exports.updateUser = async (req, res) => {
  const { userId } = req.params;
  const { name, email, employeeId, phoneNumber, address, role, password, companyId } = req.body;

  try {
    const userRef = db.collection("Users").doc(userId);
    const userDoc = await userRef.get();
    
    if (!userDoc.exists) {
      return res.status(404).json({
        success: false,
        message: "User not found."
      });
    }

    const updateData = {
      name,
      email,
      employeeId,
      phoneNumber,
      address,
      role: role.toLowerCase(),
      companyId,
      updatedAt: admin.firestore.FieldValue.serverTimestamp()
    };

    if (password) {
      updateData.password = await bcrypt.hash(password, 10);
    }

    await userRef.update(updateData);

  
    if (email !== userDoc.data().email) {
      await admin.auth().updateUser(userId, {
        email,
        displayName: name
      });
    }

    res.status(200).json({
      success: true,
      message: "User updated successfully."
    });
  } catch (err) {
    console.error("Error updating user:", err.message);
    res.status(500).json({
      success: false,
      message: "Failed to update user."
    });
  }
};


exports.softDeleteUser = async (req, res) => {
  const { userId } = req.params;
  
  try {
    const userRef = db.collection("Users").doc(userId);
    const userDoc = await userRef.get();
    
    if (!userDoc.exists) {
      return res.status(404).json({ success: false, message: "User not found." });
    }
    
    
    await userRef.update({ 
      isDeleted: true,
      deletedAt: admin.firestore.FieldValue.serverTimestamp()
    });
    
    res.status(200).json({ success: true, message: "User deleted successfully." });
  } catch (err) {
    console.error("Error deleting user:", err.message);
    res.status(500).json({ success: false, message: "Failed to delete user." });
  }
};




exports.createHardcodedSuperadmin = async (req, res) => {
  const superadminData = {
    name: "Super",
    email: "super@gmail.com",
    password: "superadmin123@#$", 
    employeeId: "SUPER002",
    phoneNumber: "1234567890", 
    address: "Admin Office", 
    role: "Superadmin",
    status: "Active",
  };

  try {
    
    const existingUser = await admin.auth().getUserByEmail(superadminData.email).catch(() => null);

    if (existingUser) {
      return res.status(400).json({
        success: false,
        message: "Superadmin already exists.",
      });
    }

    const user = await admin.auth().createUser({
      email: superadminData.email,
      password: superadminData.password,
      displayName: superadminData.name,
    });


    await db.collection("Users").doc(user.uid).set({
      name: superadminData.name,
      email: superadminData.email,
      employeeId: superadminData.employeeId,
      phoneNumber: superadminData.phoneNumber,
      address: superadminData.address,
      password: await bcrypt.hash(superadminData.password, 10), 
      role: superadminData.role,
      status: superadminData.status,
      createdAt: admin.firestore.FieldValue.serverTimestamp(),
    });

    res.status(201).json({
      success: true,
      message: "Superadmin created successfully.",
      userId: user.uid,
    });
  } catch (err) {
    console.error("Error creating Superadmin:", err.message);
    res.status(500).json({
      success: false,
      message: "Failed to create Superadmin.",
    });
  }
};


exports.login = async (req, res) => {
  const { email, password } = req.body;

  try {
    
    const userSnapshot = await db.collection("Users").where("email", "==", email).get();
    if (userSnapshot.empty) {
      return res.status(404).json({ success: false, message: "User not found." });
    }

    const userData = userSnapshot.docs[0].data();

    
    const isPasswordValid = await bcrypt.compare(password, userData.password);
    if (!isPasswordValid) {
      return res.status(401).json({ success: false, message: "Invalid credentials." });
    }


    const customToken = await admin.auth().createCustomToken(userSnapshot.docs[0].id);

    res.status(200).json({
      success: true,
      token: customToken,
      role: userData.role,
    });
  } catch (err) {
    console.error("Error during login:", err.message);
    res.status(500).json({ success: false, message: "Server error." });
  }
};


exports.getUsersByCompany = async (req, res) => {
  const { companyId, page = 1, search = "" } = req.query;
  const pageSize = 10;

  if (!companyId) {
    return res.status(400).json({
      success: false,
      message: "Company ID is required.",
    });
  }

  try {
    
    let baseQuery = db.collection("Users").where("companyId", "==", companyId);
    
  
    const allUsersSnapshot = await baseQuery.get();
    
   
    let filteredUsers = allUsersSnapshot.docs
      .map(doc => ({ id: doc.id, ...doc.data() }))
      .filter(user => !user.isDeleted);
    
  
    if (search) {
      const searchLower = search.toLowerCase();
      filteredUsers = filteredUsers.filter(user => 
        user.name?.toLowerCase().includes(searchLower) || 
        user.email?.toLowerCase().includes(searchLower) ||
        user.employeeId?.toLowerCase().includes(searchLower)
      );
    }

    const totalPages = Math.ceil(filteredUsers.length / pageSize);
    
   
    const startIndex = (page - 1) * pageSize;
    const paginatedUsers = filteredUsers.slice(startIndex, startIndex + pageSize);

    res.status(200).json({
      success: true,
      users: paginatedUsers,
      totalPages: totalPages || 1,
    });
  } catch (err) {
    console.error("Error fetching users:", err.message);
    res.status(500).json({
      success: false,
      message: "Failed to fetch users.",
    });
  }
};



exports.getUserById = async (req, res) => {
  const { userId } = req.params;
  try {
    const userDoc = await db.collection("Users").doc(userId).get();
    if (!userDoc.exists) {
      return res.status(404).json({ success: false, message: "User not found" });
    }
    res.status(200).json({ success: true, user: userDoc.data() });
  } catch (err) {
    console.error("Error fetching user:", err.message);
    res.status(500).json({ success: false, message: "Failed to fetch user" });
  }
};

exports.getActiveUsersByCompany = async (req, res) => {
  const { companyId } = req.query;

  if (!companyId) {
    return res.status(400).json({
      success: false,
      message: "Company ID is required.",
    });
  }

  try {
    const usersSnapshot = await db.collection("Users")
      .where("companyId", "==", companyId)
      .where("isDeleted", "==", false)
      .get();

    const users = usersSnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));

    res.status(200).json({
      success: true,
      users,
    });
  } catch (err) {
    console.error("Error fetching active users by company:", err.message);
    res.status(500).json({
      success: false,
      message: "Failed to fetch users.",
    });
  }
};
