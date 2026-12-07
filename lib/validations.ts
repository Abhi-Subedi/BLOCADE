import { z } from 'zod';

export const createPageSchema = z.object({
  title: z.string().trim().min(1, 'Page title is required').max(120, 'Title must be 120 characters or less'),
  notebookId: z.string().min(1, 'Please select a notebook'),
  folderId: z.string().nullable(),
  pageType: z.enum(['Lecture', 'Practical', 'Reference', 'Notes', 'Strategy']),
  tags: z.string().optional(),
});

export const createNotebookSchema = z.object({
  name: z.string().trim().min(2, 'Notebook name must be at least 2 characters').max(60, 'Name must be 60 characters or less'),
  description: z.string().trim().max(240, 'Description must be 240 characters or less').optional(),
  icon: z.enum(['graduation-cap', 'code-2', 'video', 'book-open', 'briefcase']),
});

export const createFolderSchema = z.object({
  name: z.string().trim().min(2, 'Folder name must be at least 2 characters').max(60, 'Name must be 60 characters or less'),
  description: z.string().trim().max(200, 'Description must be 200 characters or less').optional(),
  notebookId: z.string().min(1, 'Notebook is required'),
});

export const inviteCollaboratorSchema = z.object({
  email: z.string().trim().email('Please enter a valid email address'),
  target: z.string().trim().min(1, 'Select a document or workspace target'),
  permission: z.enum(['Admin', 'Editor', 'Commenter', 'Viewer']),
});

export const commentSchema = z.object({
  body: z.string().trim().min(1, 'Comment cannot be empty').max(600, 'Comment is too long'),
});

export const signInSchema = z.object({
  email: z.string().trim().email('Enter a valid email address'),
  password: z.string().min(6, 'Password must be at least 6 characters'),
});

export const createAccountSchema = z
  .object({
    fullName: z.string().trim().min(2, 'Full name is required'),
    email: z.string().trim().email('Enter a valid email address'),
    password: z
      .string()
      .min(8, 'Password must be at least 8 characters')
      .regex(/[0-9]/, 'Include at least one number'),
    confirmPassword: z.string(),
    acceptTerms: z.boolean().refine((val) => val, 'Please accept the terms to continue'),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  });

export const resetPasswordSchema = z
  .object({
    password: z.string().min(8, 'Password must be at least 8 characters'),
    confirmPassword: z.string(),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  });

export const profileSettingsSchema = z.object({
  name: z.string().trim().min(2, 'Display name is required').max(60),
  username: z
    .string()
    .trim()
    .min(2, 'Username is required')
    .max(30)
    .regex(/^[a-zA-Z0-9._-]+$/, 'Letters, numbers, dots, dashes, and underscores only'),
  email: z.string().trim().email('Enter a valid email address'),
  bio: z.string().trim().max(240, 'Bio must be 240 characters or less'),
});

export const paymentCardSchema = z.object({
  cardholder: z.string().trim().min(2, 'Cardholder name is required'),
  cardNumber: z
    .string()
    .trim()
    .regex(/^[\d\s]{13,19}$/, 'Enter a valid 13–19 digit card number'),
  expiry: z
    .string()
    .trim()
    .regex(/^(0[1-9]|1[0-2])\/\d{2}$/, 'Use MM/YY format'),
  cvc: z.string().trim().regex(/^\d{3,4}$/, 'Enter 3 or 4 digit CVC'),
});

export const createTemplateSchema = z.object({
  name: z.string().trim().min(2, 'Template name is required').max(60),
  category: z.enum([
    'Productivity',
    'Education',
    'Development',
    'Content Creation',
    'Business',
    'Personal',
  ]),
  description: z.string().trim().min(6, 'Provide a short template description').max(180),
});
