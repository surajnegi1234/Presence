
const cron = require("node-cron");
const nodemailer = require("nodemailer");
const ExcelJS = require("exceljs");
const { admin, db } = require("../firebaseAdmin");
require("dotenv").config({ path: __dirname + "/../config/config.env" });

// Function to get email configuration from Firestore
const getEmailConfig = async (companyId) => {
  try {
    const emailConfigDoc = await db.collection("EmailSettings").doc(companyId).get();
    if (emailConfigDoc.exists) {
      return emailConfigDoc.data();
    }
    // Fallback to environment variables if no config found
    return {
      email: process.env.EMAIL_USER,
      password: process.env.EMAIL_PASS
    };
  } catch (error) {
    console.error("Error fetching email config:", error);
    // Fallback to environment variables
    return {
      email: process.env.EMAIL_USER,
      password: process.env.EMAIL_PASS
    };
  }
};

// Create transporter dynamically based on company settings
const createTransporter = async (companyId) => {
  const config = await getEmailConfig(companyId);
  if (!config.email || !config.password) {
    console.warn(`No email credentials found for companyId ${companyId}. Please configure email in EmailSettings or set EMAIL_USER and EMAIL_PASS in config.env. Skipping email sending.`);
    return null;
  }
  return nodemailer.createTransport({
    service: "gmail",
    auth: {
      user: config.email,
      pass: config.password,
    },
  });
};

// Standalone function to generate Excel report for one company
const generateMonthlyReport = async (companyId) => {
  try {
    // Set start and end to previous month
    const now = new Date();
    const start = new Date(now.getFullYear(), now.getMonth() - 1, 1, 0, 0, 0, 0); // 1st of previous month
    const end = new Date(now.getFullYear(), now.getMonth(), 0, 23, 59, 59, 999);  // last day of previous month

    const allUsersSnapshot = await db
      .collection("Users")
      .where("companyId", "==", companyId)
      .get();

    const userDocs = allUsersSnapshot.docs.filter((doc) => !doc.data().isDeleted);
    if (userDocs.length === 0) throw new Error("No users found for this company");

    const userMap = {};
    userDocs.forEach((doc) => {
      const data = doc.data();
      userMap[doc.id] = {
        name: data.name,
        email: data.email,
        employeeId: data.employeeId || "-",
      };
    });

    const userIds = Object.keys(userMap);
    let attendanceQuery = db
      .collection("Attendance")
      .where("companyId", "==", companyId)
      .where("userId", "in", userIds)
      .where("timestamp", ">=", admin.firestore.Timestamp.fromDate(start))
      .where("timestamp", "<=", admin.firestore.Timestamp.fromDate(end));

    const snapshot = await attendanceQuery.get();

    const attendanceData = {};
    const dateRange = [];
    const currentDate = new Date(start);

    while (currentDate <= end) {
      const dateStr = currentDate.toLocaleDateString();
      dateRange.push(dateStr);
      attendanceData[dateStr] = {};

      userIds.forEach((userId) => {
        attendanceData[dateStr][userId] = {
          name: userMap[userId].name || "Unknown",
          email: userMap[userId].email || "Unknown",
          employeeId: userMap[userId].employeeId || "-",
          checkInTime: null,
          checkOutTime: null,
          checkInLocation: null,
          checkOutLocation: null,
          checkInTimestamp: null,
          checkOutTimestamp: null,
          status: "Absent",
        };
      });

      currentDate.setDate(currentDate.getDate() + 1);
    }

    snapshot.docs.forEach((doc) => {
      const data = doc.data();
      const date = data.timestamp.toDate().toLocaleDateString();
      const userId = data.userId;

      if (attendanceData[date] && attendanceData[date][userId]) {
        attendanceData[date][userId].status = data.status || "Present";

        if (data.type === "Check In") {
          attendanceData[date][userId].checkInTime = data.timestamp.toDate().toLocaleTimeString();
          attendanceData[date][userId].checkInLocation = data.location || "Unknown location";
          attendanceData[date][userId].checkInTimestamp = data.timestamp.toDate();
        } else if (data.type === "Check Out") {
          attendanceData[date][userId].checkOutTime = data.timestamp.toDate().toLocaleTimeString();
          attendanceData[date][userId].checkOutLocation = data.location || "Unknown location";
          attendanceData[date][userId].checkOutTimestamp = data.timestamp.toDate();
        }
      }
    });

    const workbook = new ExcelJS.Workbook();

    // Summary Sheet
    const summarySheet = workbook.addWorksheet("Summary");
    summarySheet.columns = [
      { header: "S. No", key: "sNo", width: 10 },
      { header: "Employee Name", key: "name", width: 25 },
      { header: "Employee ID", key: "employeeId", width: 18 },
      { header: "Email", key: "email", width: 25 },
      { header: "Total Days", key: "totalDays", width: 15 },
      { header: "Present", key: "presentDays", width: 15 },
      { header: "Absent", key: "absentDays", width: 15 },
    ];

    const summaryData = Object.keys(userMap).map((userId, index) => {
      const userAttendance = dateRange.map((date) => attendanceData[date][userId]);
      const presentDays = userAttendance.filter((r) => r.status === "Present").length;
      const absentDays = userAttendance.filter((r) => r.status === "Absent").length;

      return {
        sNo: index + 1,
        name: userMap[userId].name,
        employeeId: userMap[userId].employeeId,
        email: userMap[userId].email,
        totalDays: dateRange.length,
        presentDays,
        absentDays,
      };
    });

    summarySheet.addRows(summaryData);

    // Individual Sheets
    Object.keys(userMap).forEach((userId, index) => {
      const sheetName = `${userMap[userId].name}_${index + 1}`.substring(0, 31); // Max 31 chars
      const userSheet = workbook.addWorksheet(sheetName);
      userSheet.columns = [
        { header: "Date", key: "date", width: 15 },
        { header: "Name", key: "name", width: 20 },
        { header: "Employee ID", key: "employeeId", width: 18 },
        { header: "Email", key: "email", width: 25 },
        { header: "Check-In", key: "checkInTime", width: 15 },
        { header: "Check-In Location", key: "checkInLocation", width: 25 },
        { header: "Check-Out", key: "checkOutTime", width: 15 },
        { header: "Check-Out Location", key: "checkOutLocation", width: 25 },
        { header: "Status", key: "status", width: 10 },
        { header: "Duration", key: "duration", width: 15 },
      ];

      const userAttendance = dateRange.map((date) => {
        const record = attendanceData[date][userId];
        let duration = "";

        if (record.checkInTimestamp && record.checkOutTimestamp) {
          const diff = new Date(record.checkOutTimestamp) - new Date(record.checkInTimestamp);
          const hours = Math.floor(diff / (1000 * 60 * 60));
          const minutes = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
          duration = `${hours}h ${minutes}m`;
        }

        return { ...record, date, duration };
      });

      userSheet.addRows(userAttendance);
    });

    return await workbook.xlsx.writeBuffer();
  } catch (error) {
    console.error("Error generating report:", error);
    throw error;
  }
};

cron.schedule(" 15 6 1 * *", async () => {
  console.log("Running multi-tenant monthly attendance report email job...");
  try {
    const companiesSnapshot = await db.collection("Companies").get();

    for (const companyDoc of companiesSnapshot.docs) {
      const companyId = companyDoc.id;
      const companyData = companyDoc.data();

      const adminsSnapshot = await db
        .collection("Users")
        .where("companyId", "==", companyId)
        .where("role", "==", "admin")
        .get();

      const adminEmails = adminsSnapshot.docs.map((doc) => doc.data().email);

      if (adminEmails.length > 0) {
        try {
          const reportBuffer = await generateMonthlyReport(companyId);
          // Create company-specific transporter
          const transporter = await createTransporter(companyId);
          const config = await getEmailConfig(companyId);
          if (!transporter) {
            console.error(`Skipping email for company ${companyId} (${companyData.companyName}): No email credentials available.`);
            continue;
          }
          await transporter.sendMail({
            from: config.email,
            to: adminEmails,
            subject: `Monthly Attendance Report - ${companyData.companyName}`,
            text: "Please find attached the monthly attendance report.",
            attachments: [
              {
                filename: `attendance_report_${companyData.companyName}.xlsx`,
                content: reportBuffer,
              },
            ],
          });

          console.log(`Report sent to ${adminEmails.join(", ")}`);
        } catch (emailError) {
          console.error(`Failed to send email for company ${companyId}:`, emailError);
        }
      }
    }
  } catch (error) {
    console.error("Error sending multi-tenant attendance report:", error);
  }
});
