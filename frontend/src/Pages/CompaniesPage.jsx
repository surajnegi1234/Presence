import React, { useState } from "react";
import { useLocation } from "react-router-dom";
import { API_BASE_URL } from "../apiConfig";
import "../Styles/CompaniesPage.css";

const CompaniesPage = () => {
  const location = useLocation();
  const { companyId, companyName } = location.state || {};

  const [userDetails, setUserDetails] = useState({
    name: "",
    email: "",
    employeeId: "",
    phoneNumber: "",
    address: "",
    role: "",
    password: "",
  });

  const [errorMessage, setErrorMessage] = useState(""); 

  const handleInputChange = (e) => {
    const { name, value } = e.target;
    setUserDetails((prev) => ({
      ...prev,
      [name]: name === "role" ? value.toLowerCase() : value, 
    }));
  };

  const handleAddUser = async () => {
    if (!companyId) {
      setErrorMessage("No company selected.");
      return;
    }

    const { name, email, employeeId, phoneNumber, address, role, password } = userDetails;
    if (!name || !email || !employeeId || !phoneNumber || !address || !role || !password) {
      setErrorMessage("Please fill in all user details.");
      return;
    }

    try {
      const response = await fetch(`${API_BASE_URL}/companies/create-user`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${localStorage.getItem("idToken")}`,
        },
        body: JSON.stringify({
          companyId,
          name,
          email,
          employeeId,
          phoneNumber,
          address,
          role,
          password,
        }),
      });
        if (response.status === 401 || response.status === 403) {
          localStorage.clear();
          window.location.href = '/';
          return;
        }
      const data = await response.json();
      if (data.success) {
        alert("User added successfully!");
        setUserDetails({
          name: "",
          email: "",
          employeeId: "",
          phoneNumber: "",
          address: "",
          role: "",
          password: "",
        });
        setErrorMessage(""); 
      } else {
        setErrorMessage(data.message || "Failed to add user.");
      }
    } catch (err) {
      console.error("Error adding user:", err);
      setErrorMessage("An error occurred. Please try again."); 
    }
  };

  return (
    <div className="companies-page-container">
      <div className="companies-page-content">
        <h1>Add User to Company</h1>

        {/* Display Error Message */}
        {errorMessage && <div className="error-message">{errorMessage}</div>}

        {/* Display Selected Company */}
        <div className="selected-company-section">
          <label className="company-label">Company Name:</label>
          <p className="company-name">{companyName || "No company selected"}</p>
          <hr className="divider" />
        </div>

        {/* Add User Form */}
        <div className="add-user-form">
          <h2>User Details</h2>
          <input
            type="text"
            name="name"
            placeholder="Name"
            value={userDetails.name}
            onChange={handleInputChange}
            required
          />
          <input
            type="email"
            name="email"
            placeholder="Email"
            value={userDetails.email}
            onChange={handleInputChange}
            required
          />
          <input
            type="text"
            name="employeeId"
            placeholder="Employee ID"
            value={userDetails.employeeId}
            onChange={handleInputChange}
            required
          />
          <input
            type="text"
            name="phoneNumber"
            placeholder="Phone Number"
            value={userDetails.phoneNumber}
            onChange={handleInputChange}
            required
          />
          <input
            type="text"
            name="address"
            placeholder="Address"
            value={userDetails.address}
            onChange={handleInputChange}
            required
          />
          <input
            type="text"
            name="role"
            placeholder="Role (user/admin)"
            value={userDetails.role}
            onChange={handleInputChange}
            required
          />
          <input
            type="password"
            name="password"
            placeholder="Password"
            value={userDetails.password}
            onChange={handleInputChange}
            required
          />
          <button onClick={handleAddUser}>Add User</button>
        </div>
      </div>
    </div>
  );
};

export default CompaniesPage;