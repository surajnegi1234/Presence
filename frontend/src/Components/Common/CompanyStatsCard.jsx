import { motion } from "framer-motion";
import '../../Styles/Admin/CompanyStatsCard.css'; 
import React from "react";

const CompanyStatsCard = ({ name, icon: Icon, value, color }) => {
    return (
        <motion.div
            className="company-card"
            whileHover={{ 
                y: -5, 
                boxShadow: "0 25px 50px -12px rgba(0, 0, 0, 0.5)" 
            }}
        >
            <div className="company-card__content">
                <span className="company-card__title">
                    <Icon 
                        size={20} 
                        className="company-card__icon" 
                        style={{ color }} 
                    />
                    {name}
                </span>
                <p className="company-card__value">{value}</p>
            </div>
        </motion.div>
    );
};

export default CompanyStatsCard;
