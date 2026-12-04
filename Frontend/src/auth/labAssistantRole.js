const labDesignation = /\b(?:lab|laboratory)[\s_-]*(?:assistant|technician|in[\s_-]*charge)\b/i

export const isLabAssistantIdentity = (...values) => values.some(value => labDesignation.test(String(value || '').replaceAll('_', ' ')))
