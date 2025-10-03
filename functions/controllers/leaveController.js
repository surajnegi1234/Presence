const { db, admin } = require("../firebaseAdmin");


// Add to leaveController.js

// Update the calculateUsedLeaveDays function in leaveController.js
const calculateUsedLeaveDays = async (userId, leaveTypeId, year = new Date().getFullYear()) => {
  try {
    // Get the start and end of the current year
    const startOfYear = new Date(year, 0, 1); // January 1st
    const endOfYear = new Date(year, 11, 31, 23, 59, 59); // December 31st
    
    // Query both approved and pending leaves for this user and leave type within the year
    const approvedLeavesSnapshot = await db.collection("Leaves")
      .where("userId", "==", userId)
      .where("leaveType", "==", leaveTypeId)
      .where("status", "==", "Approved")
      .where("startDate", ">=", admin.firestore.Timestamp.fromDate(startOfYear))
      .where("startDate", "<=", admin.firestore.Timestamp.fromDate(endOfYear))
      .get();
    
    const pendingLeavesSnapshot = await db.collection("Leaves")
      .where("userId", "==", userId)
      .where("leaveType", "==", leaveTypeId)
      .where("status", "==", "Pending")
      .where("startDate", ">=", admin.firestore.Timestamp.fromDate(startOfYear))
      .where("startDate", "<=", admin.firestore.Timestamp.fromDate(endOfYear))
      .get();
    
    // Sum up the requested days from both approved and pending leaves
    let usedDays = 0;
    
    approvedLeavesSnapshot.forEach(doc => {
      const leaveData = doc.data();
      usedDays += leaveData.requestedDays || 0;
    });
    
    pendingLeavesSnapshot.forEach(doc => {
      const leaveData = doc.data();
      usedDays += leaveData.requestedDays || 0;
    });
    
    return usedDays;
  } catch (error) {
    console.error("Error calculating used leave days:", error);
    throw error;
  }
};


// exports.applyForLeave = async (req, res) => {
//   const { uid } = req.user;
//   const { leaveType, startDate, endDate, reason } = req.body;

//   try {
//     if (!leaveType || !startDate || !endDate) {
//       return res.status(400).json({
//         success: false,
//         message: "All fields are required (leaveType, startDate, endDate).",
//       });
//     }

//     // Fetch the user's company
//     const userDoc = await db.collection("Users").doc(uid).get();
//     if (!userDoc.exists) {
//       return res.status(404).json({ success: false, message: "User not found." });
//     }
//     const { companyId } = userDoc.data();

//     // Fetch leave types for the company
//     const leaveTypesSnapshot = await db
//       .collection("Companies")
//       .doc(companyId)
//       .collection("LeaveTypes")
//       .get();

//     const leaveTypes = leaveTypesSnapshot.docs.map((doc) => doc.data());
//     const selectedLeaveType = leaveTypes.find((type) => type.id === leaveType);

//     if (!selectedLeaveType) {
//       return res.status(400).json({
//         success: false,
//         message: "Invalid leave type.",
//       });
//     }

//     // Calculate the number of requested days
//     const start = new Date(startDate);
//     const end = new Date(endDate);
//     const requestedDays = Math.ceil((end - start) / (1000 * 60 * 60 * 24)) + 1;

//     if (requestedDays > selectedLeaveType.maxDays) {
//       return res.status(400).json({
//         success: false,
//         message: `You cannot apply for more than ${selectedLeaveType.maxDays} days for ${selectedLeaveType.name}.`,
//       });
//     }

//     // Add leave request to the database
//     await db.collection("Leaves").add({
//       userId: uid,
//       leaveType,
//       startDate: admin.firestore.Timestamp.fromDate(start),
//       endDate: admin.firestore.Timestamp.fromDate(end),
//       reason,
//       status: "Pending",
//       appliedAt: admin.firestore.FieldValue.serverTimestamp(),
//     });

//     res.status(200).json({
//       success: true,
//       message: "Leave application submitted successfully.",
//     });
//   } catch (err) {
//     console.error("Error applying for leave:", err.message);
//     res.status(500).json({
//       success: false,
//       message: "Failed to apply for leave.",
//     });
//   }
// };
// Add this function to leaveController.js
exports.getUserLeaveHistory = async (req, res) => {
  const { uid } = req.user;
  
  try {
    // Get user's leave requests
    const leavesSnapshot = await db.collection("Leaves")
      .where("userId", "==", uid)
      .orderBy("appliedAt", "desc")
      .get();
    
    // Get user's company
    const userDoc = await db.collection("Users").doc(uid).get();
    if (!userDoc.exists) {
      return res.status(404).json({ success: false, message: "User not found." });
    }
    const { companyId } = userDoc.data();
    
    // Get leave types for the company
    const leaveTypesSnapshot = await db
      .collection("Companies")
      .doc(companyId)
      .collection("LeaveTypes")
      .get();
    
    const leaveTypes = {};
    leaveTypesSnapshot.docs.forEach(doc => {
      const data = doc.data();
      leaveTypes[data.id] = data.name;
    });
    
    // Map leave requests with type names
    const leaves = leavesSnapshot.docs.map(doc => {
      const data = doc.data();
      return {
        id: doc.id,
        ...data,
        typeName: leaveTypes[data.leaveType] || "Unknown"
      };
    });
    
    res.status(200).json({
      success: true,
      leaves
    });
  } catch (err) {
    console.error("Error fetching user leave history:", err.message);
    res.status(500).json({
      success: false,
      message: "Failed to fetch leave history."
    });
  }
};

// Update the applyForLeave function to handle half-day leaves
// Update applyForLeave in leaveController.js
exports.applyForLeave = async (req, res) => {
  const { uid } = req.user;
  const { leaveType, startDate, endDate, reason } = req.body;

  console.log('Received leave application:', {
    uid,
    leaveType,
    startDate,
    endDate,
    reason
  });

  try {
    if (!leaveType || !startDate || !endDate) {
      console.log('Missing required fields:', { leaveType, startDate, endDate });
      return res.status(400).json({
        success: false,
        message: "All fields are required (leaveType, startDate, endDate).",
      });
    }

    // Fetch the user's company
    const userDoc = await db.collection("Users").doc(uid).get();
    if (!userDoc.exists) {
      console.log('User not found:', uid);
      return res.status(404).json({ success: false, message: "User not found." });
    }
    const { companyId } = userDoc.data();

    // Fetch leave types for the company
    const leaveTypesSnapshot = await db
      .collection("Companies")
      .doc(companyId)
      .collection("LeaveTypes")
      .get();

    const leaveTypes = leaveTypesSnapshot.docs.map((doc) => doc.data());
    const selectedLeaveType = leaveTypes.find((type) => type.id === leaveType);

    console.log('Leave type data:', {
      selectedLeaveType,
      allTypes: leaveTypes.map(t => ({ id: t.id, name: t.name }))
    });

    if (!selectedLeaveType) {
      console.log('Invalid leave type:', leaveType);
      return res.status(400).json({
        success: false,
        message: "Invalid leave type.",
      });
    }

    // Parse dates and set to start of day and end of day
    const start = new Date(startDate);
    start.setHours(0, 0, 0, 0);
    const end = new Date(endDate);
    end.setHours(23, 59, 59, 999);

    // Calculate the number of requested days
    const requestedDays = Math.ceil((end - start) / (1000 * 60 * 60 * 24)) + 1;

    console.log('Date calculations:', {
      start: start.toISOString(),
      end: end.toISOString(),
      requestedDays
    });

    // Check if requested days exceed max days
    if (requestedDays > selectedLeaveType.maxDays) {
      console.log('Exceeded max days:', {
        requested: requestedDays,
        max: selectedLeaveType.maxDays
      });
      return res.status(400).json({
        success: false,
        message: `You cannot apply for more than ${selectedLeaveType.maxDays} days for ${selectedLeaveType.name}.`,
      });
    }

    // Calculate used leave days for the current year
    const currentYear = new Date().getFullYear();
    const startOfYear = new Date(currentYear, 0, 1);
    const endOfYear = new Date(currentYear, 11, 31, 23, 59, 59);

    // Query both approved and pending leaves
    const [approvedLeaves, pendingLeaves] = await Promise.all([
      db.collection("Leaves")
        .where("userId", "==", uid)
        .where("leaveType", "==", leaveType)
        .where("status", "==", "Approved")
        .where("startDate", ">=", startOfYear)
        .where("startDate", "<=", endOfYear)
        .get(),
      db.collection("Leaves")
        .where("userId", "==", uid)
        .where("leaveType", "==", leaveType)
        .where("status", "==", "Pending")
        .where("startDate", ">=", startOfYear)
        .where("startDate", "<=", endOfYear)
        .get()
    ]);

    // Calculate used days
    let usedDays = 0;
    approvedLeaves.forEach(doc => {
      const data = doc.data();
      usedDays += data.requestedDays || 0;
    });
    pendingLeaves.forEach(doc => {
      const data = doc.data();
      usedDays += data.requestedDays || 0;
    });

    const remainingDays = selectedLeaveType.maxDays - usedDays;

    console.log('Leave balance:', {
      usedDays,
      remainingDays,
      maxDays: selectedLeaveType.maxDays
    });

    // Check if user has enough leave balance
    if (requestedDays > remainingDays) {
      console.log('Insufficient leave balance:', {
        requested: requestedDays,
        remaining: remainingDays
      });
      return res.status(400).json({
        success: false,
        message: `You have only ${remainingDays} days remaining for ${selectedLeaveType.name}. You cannot apply for ${requestedDays} days.`,
      });
    }

    // Add leave request to the database
    const leaveData = {
      userId: uid,
      companyId,
      leaveType,
      startDate: start,
      endDate: end,
      reason,
      status: "Pending",
      appliedAt: new Date(),
      requestedDays
    };

    console.log('Saving leave request:', leaveData);

    await db.collection("Leaves").add(leaveData);

    console.log('Leave request saved successfully');

    res.status(200).json({
      success: true,
      message: "Leave application submitted successfully.",
    });
  } catch (err) {
    console.error("Error applying for leave:", err);
    res.status(500).json({
      success: false,
      message: err.message || "Failed to apply for leave.",
    });
  }
};



exports.getLeaveRequests = async (req, res) => {
  try {
    const leaveSnapshot = await db.collection("Leaves").get();
    const usersSnapshot = await db.collection("Users").get();
    

    const users = {};
    usersSnapshot.docs.forEach((doc) => {
      users[doc.id] = doc.data().name;
    });
    
    const userDocs = usersSnapshot.docs.map(doc => doc.data());
    const companyIds = [...new Set(userDocs.map(user => user.companyId).filter(Boolean))];
    

    const leaveTypesByCompany = {};
    for (const companyId of companyIds) {
      const leaveTypesSnapshot = await db
        .collection("Companies")
        .doc(companyId)
        .collection("LeaveTypes")
        .get();
      
      const leaveTypes = {};
      leaveTypesSnapshot.docs.forEach(doc => {
        const data = doc.data();
        leaveTypes[data.id] = data.name;
      });
      
      leaveTypesByCompany[companyId] = leaveTypes;
    }
    
    
    const leaves = await Promise.all(leaveSnapshot.docs.map(async (doc) => {
      const leaveData = doc.data();
      
      
      let leaveTypeName = "Unknown";
      if (leaveData.userId && leaveData.leaveType) {
        const userDoc = await db.collection("Users").doc(leaveData.userId).get();
        if (userDoc.exists) {
          const { companyId } = userDoc.data();
          if (companyId && leaveTypesByCompany[companyId]) {
            leaveTypeName = leaveTypesByCompany[companyId][leaveData.leaveType] || "Unknown";
          }
        }
      }
      
      return {
        id: doc.id,
        ...leaveData,
        name: users[leaveData.userId] || "Unknown User",
        typeName: leaveTypeName
      };
    }));
    
    res.status(200).json({
      success: true,
      leaves,
    });
  } catch (err) {
    console.error("Error fetching leave requests:", err.message);
    res.status(500).json({
      success: false,
      message: "Failed to fetch leave requests.",
    });
  }
};

exports.updateLeaveStatus = async (req, res) => {
  const { id } = req.params;
  const { status } = req.body; 

  try {
    const leaveRef = db.collection("Leaves").doc(id);
    const leaveDoc = await leaveRef.get();

    if (!leaveDoc.exists) {
      return res.status(404).json({
        success: false,
        message: "Leave request not found.",
      });
    }

    await leaveRef.update({ status });

    res.status(200).json({
      success: true,
      message: `Leave request ${status} successfully.`,
    });
  } catch (err) {
    console.error("Error updating leave status:", err.message);
    res.status(500).json({
      success: false,
      message: "Failed to update leave status.",
    });
  }
};


exports.addLeaveType = async (req, res) => {
  const { companyId, leaveType } = req.body;

  if (!companyId || !leaveType || !leaveType.id || !leaveType.name || !leaveType.maxDays) {
    return res.status(400).json({ success: false, message: "All fields are required (companyId, leaveType)." });
  }

  try {
    const leaveTypeRef = db
      .collection("Companies")
      .doc(companyId)
      .collection("LeaveTypes")
      .doc();

    await leaveTypeRef.set(leaveType);

    res.status(201).json({ success: true, message: "Leave type added successfully." });
  } catch (err) {
    console.error("Error adding leave type:", err.message);
    res.status(500).json({ success: false, message: "Failed to add leave type." });
  }
};


//getLeaveTypes 
exports.getLeaveTypes = async (req, res) => {
  const { companyId } = req.params;
  
  try {

    if (!req.user || !req.user.uid) {
      console.error("User not found in request:", req.user);
      return res.status(401).json({ 
        success: false, 
        message: "Authentication required" 
      });
    }
    
    const userId = req.user.uid;
    console.log("Processing request for user:", userId, "company:", companyId);
    
    const leaveTypesSnapshot = await db
      .collection("Companies")
      .doc(companyId)
      .collection("LeaveTypes")
      .get();

    // Process leave types and calculate remaining days
    const leaveTypesPromises = leaveTypesSnapshot.docs.map(async (doc) => {
      const leaveType = doc.data();
      try {
        const usedDays = await calculateUsedLeaveDays(userId, leaveType.id);
        const remainingDays = Math.max(0, leaveType.maxDays - usedDays);
        
        return {
          id: leaveType.id,
          documentId: doc.id,
          name: leaveType.name,
          maxDays: leaveType.maxDays,
          usedDays,
          remainingDays
        };
      } catch (error) {
        console.error("Error calculating days for leave type:", leaveType.id, error);
        return {
          id: leaveType.id,
          documentId: doc.id,
          name: leaveType.name,
          maxDays: leaveType.maxDays,
          usedDays: 0,
          remainingDays: leaveType.maxDays
        };
      }
    });

    const leaveTypes = await Promise.all(leaveTypesPromises);
    res.status(200).json({ success: true, leaveTypes });
  } catch (err) {
    console.error("Error fetching leave types:", err.message);
    res.status(500).json({ success: false, message: "Failed to fetch leave types." });
  }
};



exports.updateLeaveType = async (req, res) => {
  const { companyId, leaveTypeId } = req.params;
  const { leaveType } = req.body;

  if (!companyId || !leaveTypeId || !leaveType || !leaveType.name || !leaveType.maxDays) {
    return res.status(400).json({ 
      success: false, 
      message: "All fields are required." 
    });
  }

  try {
    const leaveTypeRef = db
      .collection("Companies")
      .doc(companyId)
      .collection("LeaveTypes")
      .doc(leaveTypeId);

    const leaveTypeDoc = await leaveTypeRef.get();
    if (!leaveTypeDoc.exists) {
      return res.status(404).json({ 
        success: false, 
        message: "Leave type not found." 
      });
    }

    await leaveTypeRef.update({
      name: leaveType.name,
      maxDays: leaveType.maxDays,
      updatedAt: admin.firestore.FieldValue.serverTimestamp()
    });

    res.status(200).json({ 
      success: true, 
      message: "Leave type updated successfully." 
    });
  } catch (err) {
    console.error("Error updating leave type:", err.message);
    res.status(500).json({ 
      success: false, 
      message: "Failed to update leave type." 
    });
  }
};

exports.deleteLeaveType = async (req, res) => {
  const { companyId, leaveTypeId } = req.params;

  if (!companyId || !leaveTypeId) {
    return res.status(400).json({ 
      success: false, 
      message: "Company ID and leave type ID are required." 
    });
  }

  try {
    const leaveTypeRef = db
      .collection("Companies")
      .doc(companyId)
      .collection("LeaveTypes")
      .doc(leaveTypeId);

    const leaveTypeDoc = await leaveTypeRef.get();
    if (!leaveTypeDoc.exists) {
      return res.status(404).json({ 
        success: false, 
        message: "Leave type not found." 
      });
    }

    await leaveTypeRef.delete();

    res.status(200).json({ 
      success: true, 
      message: "Leave type deleted successfully." 
    });
  } catch (err) {
    console.error("Error deleting leave type:", err.message);
    res.status(500).json({ 
      success: false, 
      message: "Failed to delete leave type." 
    });
  }
};


exports.getCompanies = async (req, res) => {
  try {
    const companiesSnapshot = await db.collection("Companies").get();
    const companies = companiesSnapshot.docs.map((doc) => ({
      id: doc.id,
      ...doc.data(),
    }));

    res.status(200).json({ success: true, companies });
  } catch (err) {
    console.error("Error fetching companies:", err.message);
    res.status(500).json({ success: false, message: "Failed to fetch companies." });
  }
};

// Validate leave request
exports.validateLeaveRequest = async (req, res) => {
  const { companyId, leaveTypeId, requestedDays } = req.body;

  try {
    const companyDoc = await db.collection("LeaveTypes").doc(companyId).get();

    if (!companyDoc.exists) {
      return res.status(404).json({ success: false, message: "Company not found." });
    }

    const leaveTypes = companyDoc.data().leaveTypes || [];
    const leaveType = leaveTypes.find((type) => type.id === leaveTypeId);

    if (!leaveType) {
      return res.status(404).json({ success: false, message: "Leave type not found." });
    }

    if (requestedDays > leaveType.maxDays) {
      return res.status(400).json({
        success: false,
        message: `You cannot apply for more than ${leaveType.maxDays} days for ${leaveType.name}.`,
      });
    }

    res.status(200).json({ success: true, message: "Leave request is valid." });
  } catch (err) {
    console.error("Error validating leave request:", err.message);
    res.status(500).json({ success: false, message: "Failed to validate leave request." });
  }
};