const { admin, db } = require("../firebaseAdmin");
const ExcelJS = require("exceljs");
const { Timestamp } = require("firebase-admin/firestore");



exports.getContinuousAttendanceReport = async (req, res) => {
  const { companyId } = req;
  const { search, startDate, endDate } = req.query;
  const limit = parseInt(req.query.limit) || 20;
  const offset = parseInt(req.query.offset) || 0;

  try {
    const start = startDate ? new Date(startDate) : new Date();
    start.setHours(0, 0, 0, 0);

    const end = endDate ? new Date(endDate) : new Date();
    end.setHours(23, 59, 59, 999);

    if (isNaN(start.getTime()) || isNaN(end.getTime())) {
      return res.status(400).json({
        success: false,
        message: "Invalid startDate or endDate provided.",
      });
    }

    let userDocs = [];
    if (search) {
      const nameQuery = db.collection("Users")
        .where("companyId", "==", companyId)
        .where("name", ">=", search)
        .where("name", "<=", search + "\uf8ff");

      const emailQuery = db.collection("Users")
        .where("companyId", "==", companyId)
        .where("email", ">=", search)
        .where("email", "<=", search + "\uf8ff");

      const [nameSnapshot, emailSnapshot] = await Promise.all([nameQuery.get(), emailQuery.get()]);

      const nameDocs = nameSnapshot.docs;
      const emailDocs = emailSnapshot.docs;

      const userIds = new Set();

      for (const doc of [...nameDocs, ...emailDocs]) {
        const userData = doc.data();
        if (!userIds.has(doc.id) && !userData.isDeleted) {
          userDocs.push(doc);
          userIds.add(doc.id);
        }
      }
    } else {
      const allUsersSnapshot = await db.collection("Users").where("companyId", "==", companyId).get();
      userDocs = allUsersSnapshot.docs.filter(doc => !doc.data().isDeleted);
    }

    if (userDocs.length === 0) {
      return res.status(200).json({
        success: true,
        message: "No users found for the given search query.",
        data: [],
      });
    }

    const userMap = {};
    userDocs.forEach((doc) => {
      const userData = doc.data();
      userMap[doc.id] = {
        name: userData.name,
        email: userData.email,
        employeeId: userData.employeeId || "-",
      };
    });

    const userIds = Object.keys(userMap);
    const attendanceData = {};

    // Process users in batches of 30 (Firestore's IN clause limit)
    const batchSize = 30;
    const attendancePromises = [];

    for (let i = 0; i < userIds.length; i += batchSize) {
      const userIdBatch = userIds.slice(i, i + batchSize);
      let attendanceQuery = db.collection("Attendance")
        .where("companyId", "==", companyId)
        .where("userId", "in", userIdBatch);

      if (start) {
        attendanceQuery = attendanceQuery.where("timestamp", ">=", Timestamp.fromDate(start));
      }
      if (end) {
        attendanceQuery = attendanceQuery.where("timestamp", "<=", Timestamp.fromDate(end));
      }

      attendancePromises.push(attendanceQuery.get());
    }

    const attendanceSnapshots = await Promise.all(attendancePromises);

    const dateRange = [];
    const currentDate = new Date(start);
    while (currentDate <= end) {
      // Format date in IST
      const dateStr = currentDate.toLocaleDateString('en-US', {
        timeZone: 'Asia/Kolkata',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit'
      });
      dateRange.push(dateStr);

      if (!attendanceData[dateStr]) {
        attendanceData[dateStr] = {};
      }

      userIds.forEach(userId => {
        attendanceData[dateStr][userId] = {
          name: userMap[userId]?.name || "Unknown",
          email: userMap[userId]?.email || "Unknown",
          employeeId: userMap[userId]?.employeeId || "-",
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

    // Process all attendance records from all batches
    attendanceSnapshots.forEach(snapshot => {
      snapshot.docs.forEach((doc) => {
        const data = doc.data();
        const timestamp = data.timestamp.toDate();
        
        // Format date in IST
        const date = timestamp.toLocaleDateString('en-US', {
          timeZone: 'Asia/Kolkata',
          year: 'numeric',
          month: '2-digit',
          day: '2-digit'
        });
        
        // Format time in IST with 12-hour format
        const time = timestamp.toLocaleTimeString('en-US', {
          timeZone: 'Asia/Kolkata',
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
          hour12: true
        });
        
        const userId = data.userId;

        if (attendanceData[date] && attendanceData[date][userId]) {
          attendanceData[date][userId].status = data.status || "Present";

          if (data.type === "Check In") {
            attendanceData[date][userId].checkInTime = time;
            attendanceData[date][userId].checkInLocation = data.location || "Unknown location";
            attendanceData[date][userId].checkInTimestamp = timestamp;
          } else if (data.type === "Check Out") {
            attendanceData[date][userId].checkOutTime = time;
            attendanceData[date][userId].checkOutLocation = data.location || "Unknown location";
            attendanceData[date][userId].checkOutTimestamp = timestamp;
          }
        }
      });
    });

    const formattedAttendanceData = [];
    dateRange.forEach(date => {
      Object.keys(attendanceData[date]).forEach(userId => {
        formattedAttendanceData.push({
          date,
          ...attendanceData[date][userId],
        });
      });
    });

    formattedAttendanceData.sort((a, b) => {
      const dateA = new Date(a.date);
      const dateB = new Date(b.date);
      if (dateB - dateA !== 0) {
        return dateB - dateA;
      }
      return a.name.localeCompare(b.name);
    });

    const paginatedData = formattedAttendanceData.slice(offset, offset + limit);

    res.status(200).json({
      success: true,
      data: paginatedData,
      total: formattedAttendanceData.length,
    });
  } catch (err) {
    console.error("Error fetching continuous attendance report:", err.message);
    res.status(500).json({
      success: false,
      message: err.message,
    });
  }
};




exports.generateExcelReport = async (req, res) => {
  const { companyId } = req;
  const { search, startDate, endDate } = req.query;

  try {
    const start = startDate ? new Date(startDate) : new Date();
    start.setHours(0, 0, 0, 0);

    const end = endDate ? new Date(endDate) : new Date();
    end.setHours(23, 59, 59, 999);

    if (isNaN(start.getTime()) || isNaN(end.getTime())) {
      return res.status(400).json({
        success: false,
        message: "Invalid startDate or endDate provided.",
      });
    }

    let userDocs = [];
    if (search) {
      const nameQuery = db.collection("Users")
        .where("companyId", "==", companyId)
        .where("name", ">=", search)
        .where("name", "<=", search + "\uf8ff");

      const emailQuery = db.collection("Users")
        .where("companyId", "==", companyId)
        .where("email", ">=", search)
        .where("email", "<=", search + "\uf8ff");

      const [nameSnapshot, emailSnapshot] = await Promise.all([nameQuery.get(), emailQuery.get()]);

      const nameDocs = nameSnapshot.docs;
      const emailDocs = emailSnapshot.docs;

      const userIds = new Set();

      for (const doc of [...nameDocs, ...emailDocs]) {
        const userData = doc.data();
        if (!userIds.has(doc.id) && !userData.isDeleted) {
          userDocs.push(doc);
          userIds.add(doc.id);
        }
      }
    } else {
      const allUsersSnapshot = await db.collection("Users")
        .where("companyId", "==", companyId)
        .get();

      userDocs = allUsersSnapshot.docs.filter(doc => !doc.data().isDeleted);
    }

    if (userDocs.length === 0) {
      return res.status(200).json({
        success: true,
        message: "No users found for the given search query.",
        data: [],
      });
    }

    const userMap = {};
    userDocs.forEach((doc) => {
      const userData = doc.data();
      userMap[doc.id] = {
        name: userData.name,
        email: userData.email,
        employeeId: userData.employeeId || "-",
      };
    });

    const userIds = Object.keys(userMap);
    let attendanceQuery = db.collection("Attendance")
      .where("companyId", "==", companyId)
      .where("userId", "in", userIds);

    if (start) {
      attendanceQuery = attendanceQuery.where("timestamp", ">=", Timestamp.fromDate(start));
    }
    if (end) {
      attendanceQuery = attendanceQuery.where("timestamp", "<=", Timestamp.fromDate(end));
    }

    const snapshot = await attendanceQuery.get();

    const attendanceData = {};

    const dateRange = [];
    const currentDate = new Date(start);
    while (currentDate <= end) {
      const dateStr = currentDate.toLocaleDateString();
      dateRange.push(dateStr);

      if (!attendanceData[dateStr]) {
        attendanceData[dateStr] = {};
      }

      userIds.forEach(userId => {
        attendanceData[dateStr][userId] = {
          name: userMap[userId]?.name || "Unknown",
          email: userMap[userId]?.email || "Unknown",
          employeeId: userMap[userId]?.employeeId || "-",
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

    const formattedAttendanceData = [];
    dateRange.forEach(date => {
      Object.keys(attendanceData[date]).forEach(userId => {
        formattedAttendanceData.push({
          date,
          ...attendanceData[date][userId],
        });
      });
    });

    const workbook = new ExcelJS.Workbook();

    if (start.toDateString() === end.toDateString()) {
      const worksheet = workbook.addWorksheet("Attendance Report");
      worksheet.columns = [
        { header: "Date", key: "date", width: 15 },
        { header: "Name", key: "name", width: 20 },
        { header: "Employee ID", key: "employeeId", width: 18 },
        { header: "Email", key: "email", width: 25 },
        { header: "Check-In", key: "checkInTime", width: 15 },
        { header: "Check-In Location", key: "checkInLocation", width: 25 },
        { header: "Check-Out", key: "checkOutTime", width: 15 },
        { header: "Check-Out Location", key: "checkOutLocation", width: 25 },
        { header: "Status", key: "status", width: 10 },
      ];
      worksheet.addRows(formattedAttendanceData);
    } else {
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
        const userAttendance = dateRange.map(date => attendanceData[date][userId]);
        const presentDays = userAttendance.filter(record => record.status === "Present").length;
        const absentDays = userAttendance.filter(record => record.status === "Absent").length;

        return {
          sNo: index + 1,
          name: userMap[userId].name,
          employeeId: userMap[userId].employeeId || "-",
          email: userMap[userId].email || "-",
          totalDays: dateRange.length,
          presentDays,
          absentDays,
        };
      });

      summarySheet.addRows(summaryData);

      Object.keys(userMap).forEach((userId, index) => {
        const uniqueSheetName = `${userMap[userId].name}_${index + 1}`;
        const userSheet = workbook.addWorksheet(uniqueSheetName);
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

        const userAttendance = dateRange.map(date => {
          const record = attendanceData[date][userId];
          let duration = "";
          if (record.checkInTimestamp && record.checkOutTimestamp) {
            const diffMs = new Date(record.checkOutTimestamp) - new Date(record.checkInTimestamp);
            const hours = Math.floor(diffMs / (1000 * 60 * 60));
            const minutes = Math.floor((diffMs % (1000 * 60 * 60)) / (1000 * 60));
            duration = `${hours}h ${minutes}m`;
          }
          return { ...record, date, duration };
        });

        userSheet.addRows(userAttendance);
      });
    }

    res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
    res.setHeader("Content-Disposition", `attachment; filename=Attendance_Report_${Date.now()}.xlsx`);

    await workbook.xlsx.write(res);
    res.end();
  } catch (err) {
    console.error("Error generating Excel report:", err.message);
    res.status(500).json({
      success: false,
      message: err.message,
    });
  }
};

exports.getDashboardStats = async (req, res) => {
  try {

    const { companyId } = req;
    if (!companyId) {
      console.log("Missing companyId!");
      return res.status(400).json({
        success: false,
        message: "Missing companyId in request. Are you missing required middleware?",
      });
    }
    
    // Get all users for the company and filter in memory
    const usersSnapshot = await db.collection("Users")
      .where("companyId", "==", companyId)
      .get();
    
    // Filter out deleted users in memory
    const totalEmployees = usersSnapshot.docs.filter(doc => {
      const userData = doc.data();
      return !userData.isDeleted; // Count users where isDeleted is false or undefined
    }).length;

    // Rest of your existing code for today's date range
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const todayStart = Timestamp.fromDate(today);
    const todayEnd = new Date(today);
    todayEnd.setHours(23, 59, 59, 999);
    const todayEndTimestamp = Timestamp.fromDate(todayEnd);

    // Only count today's check-ins
    const attendanceSnapshot = await db.collection("Attendance")
      .where("companyId", "==", companyId)
      .where("timestamp", ">=", todayStart)
      .where("timestamp", "<=", todayEndTimestamp)
      .where("type", "==", "Check In")
      .get();
    const totalCheckIns = attendanceSnapshot.size;

    // Departments count
    const departmentsSnapshot = await db.collection("Departments")
      .where("companyId", "==", companyId)
      .get();
    const totalDepartments = departmentsSnapshot.size;

    // On-time check-ins for today
    const onTimeCheckInsSnapshot = await db.collection("Attendance")
      .where("companyId", "==", companyId)
      .where("timestamp", ">=", todayStart)
      .where("timestamp", "<=", todayEndTimestamp)
      .where("type", "==", "Check In")
      .where("onTime", "==", true)
      .get();
    const onTimeCheckIns = onTimeCheckInsSnapshot.size;
    const onTimePercentage = totalCheckIns > 0 ? (onTimeCheckIns / totalCheckIns) * 100 : 0;

    res.status(200).json({
      success: true,
      stats: {
        totalEmployees,
        totalCheckIns,
        totalDepartments,
        onTimePercentage: onTimePercentage.toFixed(2),
      },
    });
  } catch (err) {
    console.error("Error in getDashboardStats:", err);
    res.status(500).json({
      success: false,
      message: "Failed to fetch dashboard stats.",
    });
  }
};



exports.getAttendanceTrend = async (req, res) => {
  const { companyId } = req; 
  try {
    const attendanceSnapshot = await db.collection("Attendance").where("companyId", "==", companyId).get();

    const trend = {};
    attendanceSnapshot.forEach((doc) => {
      const { timestamp } = doc.data();
      const date = new Date(timestamp._seconds * 1000).toISOString().split("T")[0];
      trend[date] = (trend[date] || 0) + 1;
    });

    const trendArray = Object.keys(trend)
      .sort()
      .map((date) => ({ date, checkIns: trend[date] }));

    res.status(200).json({
      success: true,
      trend: trendArray,
    });
  } catch (err) {
    console.error("Error fetching attendance trend:", err.message);
    res.status(500).json({
      success: false,
      message: "Failed to fetch attendance trend.",
    });
  }
};
exports.getUsers = async (req, res) => {
  const { companyId } = req; 
  try {
    const usersSnapshot = await db.collection("Users")
      .where("companyId", "==", companyId)
      .get();
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const todayTimestamp = Timestamp.fromDate(today);

    // Prepare user list and filter out soft-deleted users
    const users = await Promise.all(
      usersSnapshot.docs
        .filter(doc => !doc.data().isDeleted) // Filter out soft-deleted users
        .map(async (doc) => {
          const userData = doc.data();
          // Get latest attendance record for today
          const attendanceSnapshot = await db.collection("Attendance")
            .where("userId", "==", doc.id)
            .where("companyId", "==", companyId)
            .where("timestamp", ">=", todayTimestamp)
            .orderBy("timestamp", "desc")
            .limit(1)
            .get();
          let status = "inactive";
          if (!attendanceSnapshot.empty) {
            const latest = attendanceSnapshot.docs[0].data();
            if (latest.type === "Check In") {
              status = "active";
            }
          }
          return {
            id: doc.id,
            ...userData,
            status,
          };
        })
    );

    res.status(200).json({
      success: true,
      users,
    });
  } catch (err) {
    console.error("Error fetching users:", err.message);
    res.status(500).json({
      success: false,
      message: "Failed to fetch users.",
    });
  }
};


exports.getUserStats = async (req, res) => {
  const { companyId } = req; 
  try {
    // Get total users (not soft deleted)
    const usersSnapshot = await db.collection("Users")
      .where("companyId", "==", companyId)
      .get();
    const filteredUsers = usersSnapshot.docs.filter(doc => !doc.data().isDeleted);
    const totalUsers = filteredUsers.length;

    // Get new users today
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const todayTimestamp = Timestamp.fromDate(today);
    
    const newUsersSnapshot = await db.collection("Users")
      .where("companyId", "==", companyId)
      .where("createdAt", ">=", todayTimestamp)
      .get();
    const newUsersToday = newUsersSnapshot.docs.filter(doc => !doc.data().isDeleted).length;

    // Get active users - users who have checked in (regardless of when) but not checked out
    const activeUserIds = new Set();
    
    // For each user, get their latest attendance record
    for (const userDoc of filteredUsers) {
      const userId = userDoc.id;
      const latestAttendanceSnapshot = await db.collection("Attendance")
        .where("userId", "==", userId)
        .orderBy("timestamp", "desc")
        .limit(1)
        .get();
      
      if (!latestAttendanceSnapshot.empty) {
        const latestRecord = latestAttendanceSnapshot.docs[0].data();
        // If the latest record is a check-in, the user is considered active
        if (latestRecord.type === "Check In") {
          activeUserIds.add(userId);
        }
      }
    }
    
    const activeUsers = activeUserIds.size;

    // Calculate churn rate
    const churnRate = totalUsers > 0 ? ((totalUsers - activeUsers) / totalUsers) * 100 : 0;

    res.status(200).json({
      success: true,
      stats: {
        totalUsers,
        newUsersToday,
        activeUsers,
        churnRate: churnRate.toFixed(2),
      },
    });
  } catch (err) {
    console.error("Error fetching user stats:", err.message);
    res.status(500).json({
      success: false,
      message: "Failed to fetch user stats.",
    });
  }
};


exports.getUserGrowthData = async (req, res) => {
  const { companyId } = req;
  try {
    const usersSnapshot = await db.collection("Users").where("companyId", "==", companyId).get();

    const userGrowth = {};

    usersSnapshot.forEach((doc) => {
      const { createdAt } = doc.data(); 
      const date = new Date(createdAt._seconds * 1000); 
      const month = date.toLocaleString("default", { month: "short" });
      const year = date.getFullYear();
      const key = `${month} ${year}`;
      userGrowth[key] = (userGrowth[key] || 0) + 1;
    });

    // Sort keys by year and month
    const sortedKeys = Object.keys(userGrowth).sort((a, b) => {
      const [monthA, yearA] = a.split(" ");
      const [monthB, yearB] = b.split(" ");
      const dateA = new Date(`${monthA} 1, ${yearA}`);
      const dateB = new Date(`${monthB} 1, ${yearB}`);
      return dateA - dateB;
    });

    const userGrowthData = sortedKeys.map((key) => ({
      month: key,
      users: userGrowth[key],
    }));

    res.status(200).json({
      success: true,
      userGrowthData,
    });
  } catch (err) {
    console.error("Error fetching user growth data:", err.message);
    res.status(500).json({
      success: false,
      message: "Failed to fetch user growth data.",
    });
  }
};

exports.getUserActivityData = async (req, res) => {
  const { companyId } = req; 
  try {
    const loginLogsSnapshot = await db.collection("LoginLogs").where("companyId", "==", companyId).get();

    const activityData = {
      Mon: { "0-4": 0, "4-8": 0, "8-12": 0, "12-16": 0, "16-20": 0, "20-24": 0 },
      Tue: { "0-4": 0, "4-8": 0, "8-12": 0, "12-16": 0, "16-20": 0, "20-24": 0 },
      Wed: { "0-4": 0, "4-8": 0, "8-12": 0, "12-16": 0, "16-20": 0, "20-24": 0 },
      Thu: { "0-4": 0, "4-8": 0, "8-12": 0, "12-16": 0, "16-20": 0, "20-24": 0 },
      Fri: { "0-4": 0, "4-8": 0, "8-12": 0, "12-16": 0, "16-20": 0, "20-24": 0 },
      Sat: { "0-4": 0, "4-8": 0, "8-12": 0, "12-16": 0, "16-20": 0, "20-24": 0 },
      Sun: { "0-4": 0, "4-8": 0, "8-12": 0, "12-16": 0, "16-20": 0, "20-24": 0 },
    };

    loginLogsSnapshot.forEach((doc) => {
      const { timestamp } = doc.data(); 
      const date = new Date(timestamp._seconds * 1000); 
      const day = date.toLocaleString("default", { weekday: "short" }); 
      const hour = date.getHours(); 

      let interval = "";
      if (hour >= 0 && hour < 4) interval = "0-4";
      else if (hour >= 4 && hour < 8) interval = "4-8";
      else if (hour >= 8 && hour < 12) interval = "8-12";
      else if (hour >= 12 && hour < 16) interval = "12-16";
      else if (hour >= 16 && hour < 20) interval = "16-20";
      else if (hour >= 20 && hour < 24) interval = "20-24";

      if (activityData[day]) {
        activityData[day][interval] += 1;
      }
    });

    const userActivityData = Object.keys(activityData).map((day) => ({
      name: day,
      ...activityData[day],
    }));

    res.status(200).json({
      success: true,
      userActivityData,
    });
  } catch (err) {
    console.error("Error fetching user activity data:", err.message);
    res.status(500).json({
      success: false,
      message: "Failed to fetch user activity data.",
    });
  }
};


exports.getUsersForRoleManagement = async (req, res) => {
  const { companyId, page = 1, limit = 10, search = "" } = req.query;
  if (!companyId) {
    return res.status(400).json({
      success: false,
      message: "Company ID is required."
    });
  }
  try {
    const usersSnapshot = await db.collection("Users")
      .where("companyId", "==", companyId)
      .where("role", "==", "user")
      .get();
    let allUsers = usersSnapshot.docs
      .map(doc => ({ id: doc.id, ...doc.data() }))
      .filter(user => !user.isDeleted);
       if (search) {
      const searchLower = search.toLowerCase();
      allUsers = allUsers.filter(user => 
        (user.name && user.name.toLowerCase().includes(searchLower)) || 
        (user.email && user.email.toLowerCase().includes(searchLower)) ||
        (user.employeeId && user.employeeId.toLowerCase().includes(searchLower))
      );
    }
    const totalUsers = allUsers.length;
    const totalPages = Math.ceil(totalUsers / limit);
    const startIndex = (page - 1) * limit;
    const paginatedUsers = allUsers.slice(startIndex, startIndex + parseInt(limit));
    res.status(200).json({
      success: true,
      users: paginatedUsers,
      totalUsers,
      totalPages,
      currentPage: parseInt(page)
    });
  } catch (err) {
    console.error("Error fetching users for role management:", err);
    res.status(500).json({
      success: false,
      message: "Failed to fetch users."
    });
  }
};

exports.promoteToAdmin = async (req, res) => {
  const { userId } = req.params;
  try {
    const userRef = db.collection("Users").doc(userId);
    const userDoc = await userRef.get();
    if (!userDoc.exists) {
      return res.status(404).json({
        success: false,
        message: "User not found."
      });
    }
    await userRef.update({
      role: "admin",
      updatedAt: admin.firestore.FieldValue.serverTimestamp()
    });
    res.status(200).json({
      success: true,
      message: "User promoted to admin successfully."
    });
  } catch (err) {
    console.error("Error promoting user to admin:", err);
    res.status(500).json({
      success: false,
      message: "Failed to promote user."
    });
  }
};





