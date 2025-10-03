const { db } = require("../firebaseAdmin");
exports.getReportSummary = async (req, res) => {
  try {
    const companiesSnapshot = await db.collection("Companies").get();
    
    // Get all users and filter out the deleted ones
    const usersSnapshot = await db.collection("Users").get();
    const activeUsers = usersSnapshot.docs.filter(doc => !doc.data().isDeleted).length;

    res.status(200).json({
      success: true,
      totalCompanies: companiesSnapshot.size,
      totalUsers: activeUsers, // Return only active users count
    });
  } catch (err) {
    console.error("Error fetching report summary:", err.message);
    res.status(500).json({ success: false, message: "Failed to fetch report summary." });
  }
};

exports.getCompanyUsers = async (req, res) => {
  const { companyId, startDate, endDate } = req.query;

  try {
    let query = db.collection("Users").where("companyId", "==", companyId);

    if (startDate) {
      query = query.where("createdAt", ">=", new Date(startDate));
    }
    if (endDate) {
      query = query.where("createdAt", "<=", new Date(endDate));
    }

    const snapshot = await query.get();
    
    const users = snapshot.docs.map((doc) => {
      const data = doc.data();
      return {
        id: doc.id,
        ...data,
        isActive: !data.isDeleted, 
      };
    });

    res.status(200).json({ success: true, users });
  } catch (err) {
    console.error("Error fetching company users:", err.message);
    res.status(500).json({ success: false, message: "Failed to fetch company users." });
  }
};