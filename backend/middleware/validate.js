import validator from 'validator';
import { AppError } from './error.js';

// Sanitize and validate incident input
export const validateIncidentInput = (req, res, next) => {
  const { title, description, category, severity, areaName, lat, lng } = req.body;

  // Title
  if (!title || typeof title !== 'string') {
    return next(new AppError('Title is required', 400));
  }
  req.body.title = validator.escape(title.trim()).substring(0, 150);
  if (req.body.title.length < 5) {
    return next(new AppError('Title must be at least 5 characters', 400));
  }

  // Description
  if (description) {
    if (typeof description !== 'string') {
      return next(new AppError('Invalid description format', 400));
    }
    req.body.description = validator.escape(description.trim()).substring(0, 2000);
  }

  // Category
  const validCategories = [
    'infrastructure', 'disaster', 'corruption', 'environment',
    'health_food', 'child_safety', 'women_safety', 'crime_safety',
    'consumer_fraud', 'medical_emergency', 'fire_hazard', 'other',
  ];
  if (!category || !validCategories.includes(category)) {
    return next(new AppError('Invalid category', 400));
  }

  // Severity
  const validSeverities = ['low', 'medium', 'high', 'critical'];
  if (!severity || !validSeverities.includes(severity)) {
    return next(new AppError('Invalid severity level', 400));
  }

  // Location
  const latitude = parseFloat(lat);
  const longitude = parseFloat(lng);
  if (isNaN(latitude) || isNaN(longitude)) {
    return next(new AppError('Valid coordinates are required', 400));
  }
  if (latitude < -90 || latitude > 90 || longitude < -180 || longitude > 180) {
    return next(new AppError('Coordinates out of valid range', 400));
  }

  // Area name
  if (!areaName || typeof areaName !== 'string') {
    return next(new AppError('Area name is required', 400));
  }
  req.body.areaName = validator.escape(areaName.trim()).substring(0, 200);

  next();
};

// Sanitize comment input
export const validateCommentInput = (req, res, next) => {
  const { text } = req.body;
  if (!text || typeof text !== 'string') {
    return next(new AppError('Comment text is required', 400));
  }
  req.body.text = validator.escape(text.trim()).substring(0, 500);
  if (req.body.text.length < 1) {
    return next(new AppError('Comment cannot be empty', 400));
  }
  next();
};

// Validate phone number
export const validatePhone = (req, res, next) => {
  const { phone } = req.body;
  if (!phone || typeof phone !== 'string') {
    return next(new AppError('Phone number is required', 400));
  }
  // Sanitize: only allow digits and +
  const cleaned = phone.replace(/[^\d+]/g, '');
  if (!/^\+91[6-9]\d{9}$/.test(cleaned)) {
    return next(new AppError('Invalid Indian phone number. Use format: +91XXXXXXXXXX', 400));
  }
  req.body.phone = cleaned;
  next();
};

// Generic string sanitizer
export const sanitizeBody = (fields) => {
  return (req, res, next) => {
    fields.forEach((field) => {
      if (req.body[field] && typeof req.body[field] === 'string') {
        req.body[field] = validator.escape(req.body[field].trim());
      }
    });
    next();
  };
};
