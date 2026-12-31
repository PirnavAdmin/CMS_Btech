/**
 * Settings & Privacy API Service
 * Pure live integration with .NET 8 Web API (Hostinger Cloud MySQL DB).
 * No mock data, no localStorage caching, no simulated fallbacks.
 */

import { apiClient, API_ENDPOINTS } from '../../../../services/api';

const unwrap = (response) => {
  const payload = response?.data ?? response;
  return payload?.data ?? payload;
};

export const settingsService = {
  getSettings: async () => {
    const response = await apiClient.get(API_ENDPOINTS.SETTINGS.BASE);
    return unwrap(response);
  },

  getPublicPaymentConfig: async () => {
    const response = await apiClient.get(API_ENDPOINTS.SETTINGS.PUBLIC_PAYMENT_CONFIG);
    return unwrap(response);
  },

  updatePaymentSettings: async (paymentData) => {
    const response = await apiClient.put(API_ENDPOINTS.SETTINGS.PAYMENTS, paymentData);
    const result = unwrap(response);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('cms:canteen_payment_settings_updated', { detail: result || paymentData }));
    }
    return result;
  },

  updateOrderRules: async (rulesData) => {
    const response = await apiClient.put(API_ENDPOINTS.SETTINGS.RULES, rulesData);
    return unwrap(response);
  }
};

export default settingsService;
