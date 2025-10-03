const nodemailer = require("nodemailer");
const { admin, db } = require("../firebaseAdmin");

exports.getEmailSettings = async (req, res) => {
  try {
    const { companyId } = req.params;
    

  
    if (req.user.role !== 'admin') {
      console.log('getEmailSettings: Not admin, role:', req.user.role);
      return res.status(403).json({ success: false, message: 'Unauthorized' });
    }
    if (req.user.role === 'admin' && req.user.companyId !== companyId) {
      console.log('getEmailSettings: Admin companyId mismatch:', req.user.companyId, companyId);
      return res.status(403).json({ success: false, message: 'Unauthorized' });
    }
    const emailConfigDoc = await db.collection("EmailSettings").doc(companyId).get();
    if (emailConfigDoc.exists) {
      
      const settings = emailConfigDoc.data();
      if (settings.password) {
        settings.password = '••••••••'; 
      }
      return res.status(200).json({ success: true, data: settings });
    }
    return res.status(200).json({ 
      success: true, 
      data: {
        email: "",
        password: ""
      }
    });
  } catch (error) {
    console.error('Error fetching email settings:', error);
    return res.status(500).json({ success: false, message: 'Server error' });
  }
};

// Update email settings for a company
exports.updateEmailSettings = async (req, res) => {
  try {
    const { companyId } = req.params;
    const { email, password } = req.body;
    debugger; // Debug: Entry point
    console.log('updateEmailSettings: req.user:', req.user);
    console.log('updateEmailSettings: companyId param:', companyId);
    console.log('updateEmailSettings: body:', req.body);
    // Check if user has permission to update this company's settings
    if (req.user.role !== 'admin' && req.user.role !== 'Superadmin') {
      console.log('updateEmailSettings: Not admin/superadmin, role:', req.user.role);
      return res.status(403).json({ success: false, message: 'Unauthorized' });
    }
    if (req.user.role === 'admin' && req.user.companyId !== companyId) {
      console.log('updateEmailSettings: Admin companyId mismatch:', req.user.companyId, companyId);
      return res.status(403).json({ success: false, message: 'Unauthorized' });
    }
    // Validate required fields
    if (!email) {
      console.log('updateEmailSettings: Missing email');
      return res.status(400).json({ success: false, message: 'Email is required' });
    }
    const emailConfigRef = db.collection("EmailSettings").doc(companyId);
    const emailConfigDoc = await emailConfigRef.get();
    const updatedSettings = {
      email,
      updatedAt: new Date()
    };
    // Only update password if provided and not masked
    if (password && password !== '••••••••') {
      updatedSettings.password = password;
    } else if (emailConfigDoc.exists) {
      // Keep existing password
      const existingData = emailConfigDoc.data();
      updatedSettings.password = existingData.password;
    }
    await emailConfigRef.set(updatedSettings, { merge: true });
    // Test the email configuration
    try {
      const testTransporter = nodemailer.createTransport({
        service: "gmail",
        auth: {
          user: email,
          pass: updatedSettings.password
        }
      });
      await testTransporter.verify();
      return res.status(200).json({ success: true, message: 'Email settings updated and verified successfully' });
    } catch (emailError) {
      // Still save the settings but return a warning
      console.log('updateEmailSettings: Email verification failed:', emailError);
      return res.status(200).json({ 
        success: true, 
        warning: true,
        message: 'Email settings saved but verification failed. Please check your settings.',
        error: emailError.message
      });
    }
  } catch (error) {
    console.error('Error updating email settings:', error);
    return res.status(500).json({ success: false, message: 'Server error' });
  }
};
