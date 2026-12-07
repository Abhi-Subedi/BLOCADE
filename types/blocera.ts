import type { JSONContent } from '@tiptap/core';

export type ThemeMode = 'light' | 'dark' | 'system';
export type InterfaceDensity = 'comfortable' | 'compact';
export type SidebarLayoutPref = 'expanded' | 'collapsed' | 'remember';
export type WorkspaceRole = 'Owner' | 'Admin' | 'Editor' | 'Commenter' | 'Viewer';

export interface WorkspaceUser {
  id: string;
  name: string;
  username: string;
  email: string;
  bio: string;
  planLabel: string;
  avatarUrl?: string;
}

export interface Notebook {
  id: string;
  slug: string;
  name: string;
  description: string;
  icon: 'graduation-cap' | 'code-2' | 'video' | 'book-open' | 'briefcase';
  createdAt: string;
  owner: string;
  lastActivity: string;
}

export interface Folder {
  id: string;
  slug: string;
  notebookId: string;
  name: string;
  description: string;
  icon: 'atom' | 'calculator' | 'code-2' | 'book-open' | 'folder' | 'sparkles' | 'layers';
  lastEdited: string;
}

export interface DocumentComment {
  id: string;
  author: string;
  body: string;
  createdAt: string;
}

export interface PageDocument {
  id: string;
  title: string;
  subtitle: string;
  preview: string;
  notebookId: string;
  notebookName: string;
  folderId: string | null;
  folderName: string;
  tags: string[];
  pageType: 'Lecture' | 'Practical' | 'Reference' | 'Notes' | 'Strategy';
  favorite: boolean;
  editedLabel: string;
  editedOrder: number;
  createdAt: string;
  createdOrder: number;
  lastOpenedLabel: string;
  recentGroup: 'Today' | 'Yesterday' | 'Earlier this week';
  author: string;
  content: JSONContent;
  comments: DocumentComment[];
}

export interface TemplateItem {
  id: string;
  name: string;
  category:
    | 'Productivity'
    | 'Education'
    | 'Development'
    | 'Content Creation'
    | 'Business'
    | 'Personal';
  description: string;
  icon: string;
  author: string;
  popularScore: number;
  recentAddedOrder: number;
  recentUsedOrder: number;
  favorite: boolean;
  previewHeading: string;
  blockTypesSummary: string;
  content: JSONContent;
}

export interface CustomTemplate {
  id: string;
  name: string;
  category: TemplateItem['category'];
  description: string;
  updatedLabel: string;
  uses: number;
  content: JSONContent;
}

export interface SharedItem {
  id: string;
  title: string;
  kind: 'page' | 'notebook';
  sharedWith: string;
  permission: Exclude<WorkspaceRole, 'Owner'>;
  sharedDate: string;
  lastActivity: string;
  linkAccess: 'restricted' | 'anyone';
}

export interface ReceivedShare {
  id: string;
  pageId: string;
  title: string;
  ownerName: string;
  permission: Exclude<WorkspaceRole, 'Owner'>;
  sharedDate: string;
  lastEdited: string;
}

export interface PendingInvitation {
  id: string;
  email: string;
  target: string;
  permission: Exclude<WorkspaceRole, 'Owner'>;
  sentDate: string;
}

export interface ReceivedInvitation {
  id: string;
  workspaceOrItem: string;
  invitedBy: string;
  permission: Exclude<WorkspaceRole, 'Owner'>;
}

export interface TeamMember {
  id: string;
  name: string;
  email: string;
  role: WorkspaceRole;
  status: 'Active' | 'Pending';
}

export interface InvoiceRecord {
  id: string;
  date: string;
  description: string;
  amount: string;
  status: 'Paid' | 'Pending' | 'Failed' | 'Refunded';
}

export interface PaymentMethodRecord {
  id: string;
  brand: string;
  last4: string;
  expiry: string;
  isDefault: boolean;
  cardholder: string;
}

export interface ActivityEntry {
  id: string;
  actionText: string;
  targetName: string;
  timeLabel: string;
  notebookId?: string;
  folderId?: string;
  isRecentHighlight?: boolean;
}

export interface EditorPreferences {
  fontSize: 'small' | 'medium' | 'large';
  textStyle: 'sans' | 'serif' | 'mono';
  pageWidth: 'standard' | 'wide';
  defaultLocation: string;
  spellcheck: boolean;
  enterCreatesBlock: boolean;
  showBlockHandles: boolean;
  enableSlashCommands: boolean;
  enableMarkdownShortcuts: boolean;
  confirmBlockDelete: boolean;
}

export interface NotificationPreferences {
  inAppMentions: boolean;
  inAppComments: boolean;
  inAppInvitations: boolean;
  inAppWorkspaceUpdates: boolean;
  inAppCollabActivity: boolean;
  emailImportant: boolean;
  emailWeeklySummary: boolean;
  emailAnnouncements: boolean;
  emailSecurity: boolean;
}

export interface ToastMessage {
  id: string;
  title: string;
  variant?: 'default' | 'success' | 'warning' | 'danger';
}
