const { db } = require("../firebaseAdmin");



exports.getAllCompanies = async (req, res) => {
  try {
    const companiesSnapshot = await db.collection("Companies").get();
    const companies = companiesSnapshot.docs
      .map((doc) => ({
        id: doc.id,
        ...doc.data(),
      }))
      .filter(company => !company.isDeleted);

    res.status(200).json({
      success: true,
      companies,
    });
  } catch (err) {
    console.error("Error fetching companies:", err.message);
    res.status(500).json({
      success: false,
      message: "Failed to fetch companies.",
    });
  }
};

exports.createCompany = async (req, res) => {
  const { companyName, email, phone, address, street, city, state, zip, country } = req.body;

  // Validate mandatory fields
  if (!companyName || !email || !address || !city || !state || !zip || !country) {
    return res.status(400).json({
      success: false,
      message: "Please fill in all mandatory fields.",
    });
  }

  try {
    // Before adding the new company
   // Check for companies with the same email and not deleted (isDeleted missing or false)
const existing = await db.collection("Companies")
.where("email", "==", email)
.get();

const duplicate = existing.docs.find(doc => !doc.data().isDeleted);

if (duplicate) {
return res.status(400).json({
  success: false,
  message: "A company with this email already exists.",
});
}

    const newCompany = {
      companyName,
      email,
      phone: phone || null,
      address,
      street: street || null,
      city,
      state,
      zip,
      country,
      createdAt: new Date(),
    };

    const companyRef = await db.collection("Companies").add(newCompany);

    const data = {
      success: true,
      message: "Company created successfully.",
      company: { id: companyRef.id, ...newCompany }, 
    };

    console.log("Response from backend:", data);

    res.status(201).json(data);
  } catch (err) {
    console.error("Error creating company:", err.message);
    res.status(500).json({
      success: false,
      message: "Failed to create company.",
    });
  }
};


exports.updateCompany = async (req, res) => {
  const { companyId } = req.params;
  const { companyName, email, phone, address, street, city, state, zip, country } = req.body;

  try {
    const companyRef = db.collection("Companies").doc(companyId);
    const companyDoc = await companyRef.get();
    
    if (!companyDoc.exists) {
      return res.status(404).json({
        success: false,
        message: "Company not found."
      });
    }
    
    const updateData = {
      companyName,
      email,
      phone: phone || null,
      address,
      street: street || null,
      city,
      state,
      zip,
      country,
      updatedAt: new Date()
    };
    
    await companyRef.update(updateData);
    
    res.status(200).json({
      success: true,
      message: "Company updated successfully.",
      company: { id: companyId, ...updateData }
    });
  } catch (err) {
    console.error("Error updating company:", err.message);
    res.status(500).json({
      success: false,
      message: "Failed to update company."
    });
  }
};

exports.softDeleteCompany = async (req, res) => {
  const { companyId } = req.params;
  
  try {
    const companyRef = db.collection("Companies").doc(companyId);
    const companyDoc = await companyRef.get();
    
    if (!companyDoc.exists) {
      return res.status(404).json({
        success: false,
        message: "Company not found."
      });
    }
    
    await companyRef.update({ 
      isDeleted: true,
      deletedAt: new Date()
    });
    
    res.status(200).json({
      success: true,
      message: "Company deleted successfully."
    });
  } catch (err) {
    console.error("Error deleting company:", err.message);
    res.status(500).json({
      success: false,
      message: "Failed to delete company."
    });
  }
};


exports.getCompanyDashboardData = async (req, res) => {
  const { companyId } = req.params;

  try {
    // Fetch company stats
    const usersSnapshot = await db
      .collection("Users")
      .where("companyId", "==", companyId)
      .get();

    const totalUsers = usersSnapshot.size;
    const activeUsers = usersSnapshot.docs.filter((doc) => !doc.data().isDeleted).length;

    // Fetch user list
    const users = usersSnapshot.docs.map((doc) => ({
      id: doc.id,
      name: doc.data().name,
      email: doc.data().email,
      employeeId: doc.data().employeeId,
      phoneNumber: doc.data().phoneNumber,
      isDeleted: doc.data().isDeleted || false,
    }));

    res.status(200).json({
      success: true,
      stats: {
        totalUsers,
        activeUsers,
      },
      users,
    });
  } catch (err) {
    console.error("Error fetching company dashboard data:", err.message);
    res.status(500).json({
      success: false,
      message: "Failed to fetch company dashboard data.",
    });
  }
};

