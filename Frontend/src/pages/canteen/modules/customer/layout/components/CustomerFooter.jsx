import { customerCanteenPath } from '@/modules/canteen/utils/canteenPortalPaths.js';
import React from 'react';
import { Link } from 'react-router-dom';
import { Utensils, Shield } from 'lucide-react';
import styles from '../styles/customerLayout.module.css';

export const CustomerFooter = () => {
  return (
    <footer className={styles.footer}>
      <div className={styles.footerInner}>
        <div className={styles.footerTop}>
          <div className={styles.footerCol}>
            <div className={styles.footerBrand}>
              <div className={styles.footerLogo}>
                <Utensils size={18} />
              </div>
              <span className={styles.footerTitle}>Campus Canteen</span>
            </div>
            <p className={styles.footerDesc}>
              Integrated dining management and digital token system for students and faculty. Enjoy fast prep, nutritional transparency, and contactless counter pickup.
            </p>
          </div>

          <div className={styles.footerCol}>
            <h4 className={styles.footerHeading}>Quick Links</h4>
            <div className={styles.footerLinksList}>
              <Link to={customerCanteenPath('dashboard')}>Dashboard Overview</Link>
              <Link to={customerCanteenPath('menu')}>Canteen Menu</Link>
              <Link to={customerCanteenPath('orders')}>Live Order Tracking</Link>
              <Link to={customerCanteenPath('order-history')}>Order Receipts</Link>
            </div>
          </div>

          <div className={styles.footerCol}>
            <h4 className={styles.footerHeading}>Dining Timings</h4>
            <p>Operating hours and contact details are listed on your campus outlet page.</p>
          </div>

          <div className={styles.footerCol}>
            <h4 className={styles.footerHeading}>Campus Trust</h4>
            <div className={styles.trustBadge}>
              <Shield size={16} className={styles.trustIcon} />
              <span>Campus Kitchen Information</span>
            </div>
            <p className={styles.trustSubtext}>
              See your campus outlet for food safety information and service times.
            </p>
          </div>
        </div>

        <div className={styles.footerBottom}>
          <p>CMS BTech Campus Canteen</p>
          <div className={styles.footerPolicyLinks}>
            <Link to={customerCanteenPath('feedback')}>Data Privacy Notice</Link>
            <span>•</span>
            <Link to={customerCanteenPath('feedback')}>Allergy & Dietary Advisory</Link>
          </div>
        </div>
      </div>
    </footer>
  );
};

export default CustomerFooter;
