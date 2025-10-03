const { admin, db } = require("../firebaseAdmin");
const axios = require("axios");
const { Timestamp, FieldValue } = require('firebase-admin/firestore');

exports.checkIn = async (req, res) => {
  const { uid } = req.user; 
  const { latitude, longitude } = req.body;

  try {
    const userDoc = await db.collection("Users").doc(uid).get();
    if (!userDoc.exists) {
      return res.status(404).json({ success: false, message: "User not found." });
    }
    const { companyId } = userDoc.data();

    // Check if user has already checked in today
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const tomorrow = new Date(today);
    tomorrow.setDate(tomorrow.getDate() + 1);

    const existingCheckInSnapshot = await db.collection("Attendance")
      .where("userId", "==", uid)
      .where("type", "==", "Check In")
      .where("timestamp", ">=", today)
      .where("timestamp", "<", tomorrow)
      .limit(1)
      .get();
    
    if (!existingCheckInSnapshot.empty) {
      return res.status(400).json({
        success: false,
        message: "You have already checked in today. You can only check in once per day."
      });
    }

    //OpenStreetMap Nominatim for reverse geocoding
    let location = "Unknown location";
    try {
      const geoResponse = await axios.get(
        `https://nominatim.openstreetmap.org/reverse?lat=${latitude}&lon=${longitude}&format=json&addressdetails=1`,
        {
          headers: {
            'User-Agent': 'AuthTrack/1.0 (your@email.com)', 
            'Accept-Language': 'en'
          }
        }
      );
      location = geoResponse.data.display_name || location;
    } catch (geoErr) {
      console.error("OpenStreetMap reverse geocoding failed:", geoErr.message);
    }

    await db.collection("Attendance").add({
      userId: uid,
      companyId, 
      latitude,
      longitude,
      location,
      timestamp: Timestamp.now(),
      type: "Check In",
    });

    res.status(200).json({
      success: true,
      message: "Check-in successful",
      location,
    });
  } catch (err) {
    console.error("Error during check-in:", err.message);
    res.status(500).json({
      success: false,
      message: err.message,
    });
  }
};

// GPS-based check-out
exports.checkOut = async (req, res) => {
  const { uid } = req.user; 
  const { latitude, longitude } = req.body;

  try {
    const userDoc = await db.collection("Users").doc(uid).get();
    if (!userDoc.exists) {
      return res.status(404).json({ success: false, message: "User not found." });
    }
    const { companyId } = userDoc.data();

    // Use OpenStreetMap Nominatim for reverse geocoding
    let location = "Unknown location";
    try {
      const geoResponse = await axios.get(
        `https://nominatim.openstreetmap.org/reverse?lat=${latitude}&lon=${longitude}&format=json&addressdetails=1`,
        {
          headers: {
            'User-Agent': 'AuthTrack/1.0 (your@email.com)',
            'Accept-Language': 'en'
          }
        }
      );
      location = geoResponse.data.display_name || location;
    } catch (geoErr) {
      console.error("OpenStreetMap reverse geocoding failed:", geoErr.message);
    }

    await db.collection("Attendance").add({
      userId: uid,
      companyId, 
      latitude,
      longitude,
      location,
      timestamp: Timestamp.now(),
      type: "Check Out",
    });

    res.status(200).json({
      success: true,
      message: "Check-out successful",
      location,
    });
  } catch (err) {
    console.error("Error during check-out:", err.message);
    res.status(500).json({
      success: false,
      message: err.message,
    });
  }
};

// Auto-absent marking 


exports.getAttendanceHistory = async (req, res) => {
  const { uid } = req.user;
  try {
    const snapshot = await db
      .collection("Attendance")
      .where("userId", "==", uid)
      .orderBy("timestamp", "desc")
      .get();

    
    const attendance = snapshot.docs.map((doc) => {
      const data = doc.data();
      return {
        id: doc.id,
        ...data,
        checkInLocation: data.type === "Check In" ? data.location : null,
        checkOutLocation: data.type === "Check Out" ? data.location : null,
      };
    });

    console.log("Fetched Attendance Records:", attendance);

    res.status(200).json({
      success: true,
      attendance,
    });
  } catch (err) {
    console.error("Error fetching attendance history:", err.message);
    res.status(500).json({
      success: false,
      message: "Failed to fetch attendance history.",
    });
  }
};

// Update this function in attendanceController.js
exports.getAttendanceStatus = async (req, res) => {
  const { uid } = req.user;
  try {
   
    const latestAttendanceSnapshot = await db.collection("Attendance")
      .where("userId", "==", uid)
      .orderBy("timestamp", "desc")
      .limit(1)
      .get();
    
    let status = "Not Checked In";
    
    if (!latestAttendanceSnapshot.empty) {
      const latestRecord = latestAttendanceSnapshot.docs[0].data();
      
      // If the latest record is a check-in, the user is still checked in
      if (latestRecord.type === "Check In") {
        status = "Checked In";
      }
      // If the latest record is a check-out, the user is checked out
      else if (latestRecord.type === "Check Out") {
        status = "Checked Out";
      }
    }
    
    res.status(200).json({
      success: true,
      status
    });
  } catch (err) {
    console.error("Error fetching attendance status:", err.message);
    res.status(500).json({
      success: false,
      message: "Failed to fetch attendance status."
    });
  }
};

exports.getRegularHistory = async (req, res) => {
  try {
    const userId = req.user.uid; 
    const { startDate, endDate } = req.query;
    

    const end = endDate ? new Date(endDate) : new Date();
    let start = startDate ? new Date(startDate) : new Date();
    if (!startDate) {
      start.setDate(end.getDate() - 6); 
    }
   
    start.setHours(0, 0, 0, 0);
    end.setHours(23, 59, 59, 999);
    
   
    const attendanceRef = db.collection('Attendance');
    const snapshot = await attendanceRef
      .where('userId', '==', userId)
      .where('timestamp', '>=', start)
      .where('timestamp', '<=', end)
      .orderBy('timestamp', 'desc')
      .get();
    
    const attendanceData = {};
    
 
    snapshot.forEach(doc => {
      const data = doc.data();
      // Convert Firestore timestamp to Date
      const timestamp = data.timestamp.toDate();
      
      // Format date in IST
      const dateStr = timestamp.toLocaleDateString('en-US', {
        timeZone: 'Asia/Kolkata',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit'
      });
      
      // Format time in IST
      const timeStr = timestamp.toLocaleTimeString('en-US', {
        timeZone: 'Asia/Kolkata',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: true
      });
      
      if (!attendanceData[dateStr]) {
        attendanceData[dateStr] = {
          date: dateStr,
          checkInTime: null,
          checkOutTime: null,
          status: 'Absent',
          rawDate: timestamp
        };
      }
      
      if (data.type === 'Check In') {
        attendanceData[dateStr].checkInTime = timeStr;
        attendanceData[dateStr].status = data.status || 'Present';
      } else if (data.type === 'Check Out') {
        attendanceData[dateStr].checkOutTime = timeStr;
      }
    });
    
    const dateRange = [];
    const currentDate = new Date(start);
    
    while (currentDate <= end) {
      const dateStr = currentDate.toLocaleDateString('en-US', {
        timeZone: 'Asia/Kolkata',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit'
      });
      
      if (!attendanceData[dateStr]) {
        dateRange.push({
          date: dateStr,
          checkInTime: null,
          checkOutTime: null,
          status: 'Absent',
          rawDate: new Date(currentDate)
        });
      } else {
        dateRange.push(attendanceData[dateStr]);
      }
      
      currentDate.setDate(currentDate.getDate() + 1);
    }
    
    dateRange.sort((a, b) => b.rawDate - a.rawDate);
    
    res.json({
      success: true,
      attendance: dateRange
    });
  } catch (error) {
    console.error('Error fetching continuous attendance:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch attendance records'
    });
  }
}
