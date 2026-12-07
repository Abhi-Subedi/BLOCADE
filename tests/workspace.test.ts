import { beforeEach, describe, expect, test } from 'bun:test';
import {
  createAccountSchema,
  createFolderSchema,
  createNotebookSchema,
  createPageSchema,
  createTemplateSchema,
  inviteCollaboratorSchema,
  paymentCardSchema,
  profileSettingsSchema,
  resetPasswordSchema,
  signInSchema,
} from '@/lib/validations';
import { sanitizeSafeUrl } from '@/lib/url-safety';
import {
  apiWorkspaceService,
  LocalMockWorkspaceService,
} from '@/services/workspace-service';
import { useWorkspaceStore } from '@/stores/workspace-store';

describe('Blocera Zod Validation Schemas', () => {
  test('validates page, notebook, folder, and template schemas', () => {
    expect(
      createPageSchema.safeParse({
        title: 'Maxwell Equations Summary',
        notebookId: 'nb-university',
        folderId: 'f-physics',
        pageType: 'Lecture',
      }).success
    ).toBe(true);

    expect(
      createPageSchema.safeParse({
        title: '   ',
        notebookId: 'nb-university',
        folderId: null,
        pageType: 'Notes',
      }).success
    ).toBe(false);

    expect(
      createNotebookSchema.safeParse({
        name: 'Systems Research',
        icon: 'code-2',
      }).success
    ).toBe(true);

    expect(
      createFolderSchema.safeParse({
        name: 'A',
        notebookId: 'nb-university',
      }).success
    ).toBe(false);

    expect(
      createTemplateSchema.safeParse({
        name: 'Lab Brief',
        category: 'Education',
        description: 'Structured template for weekly physics labs.',
      }).success
    ).toBe(true);
  });

  test('validates collaborator invite, profile, auth, reset, and payment card schemas', () => {
    expect(
      inviteCollaboratorSchema.safeParse({
        email: 'teammate@blocera.app',
        target: 'Electromagnetism',
        permission: 'Editor',
      }).success
    ).toBe(true);

    expect(
      profileSettingsSchema.safeParse({
        name: 'Abhinandan',
        username: 'abhinandan.m',
        email: 'abhinandan@blocera.app',
        bio: 'CS & Physics notes.',
      }).success
    ).toBe(true);

    expect(
      signInSchema.safeParse({ email: 'bad-email', password: '123' }).success
    ).toBe(false);

    expect(
      createAccountSchema.safeParse({
        fullName: 'Abhinandan',
        email: 'abhi@university.edu',
        password: 'Password1',
        confirmPassword: 'Password2',
        acceptTerms: true,
      }).success
    ).toBe(false);

    expect(
      resetPasswordSchema.safeParse({
        password: 'StrongPassword1',
        confirmPassword: 'StrongPassword1',
      }).success
    ).toBe(true);

    expect(
      paymentCardSchema.safeParse({
        cardholder: 'Abhinandan',
        cardNumber: '4242 4242 4242 4242',
        expiry: '08/28',
        cvc: '123',
      }).success
    ).toBe(true);
  });
});

describe('URL Safety Sanitizer', () => {
  test('blocks javascript:, vbscript:, and data: schemes', () => {
    expect(sanitizeSafeUrl('javascript:alert(1)').valid).toBe(false);
    expect(sanitizeSafeUrl('data:text/html,<script>alert(1)</script>').valid).toBe(false);
    expect(sanitizeSafeUrl('vbscript:msgbox(1)').valid).toBe(false);
  });

  test('allows safe https links and local /images paths when permitted', () => {
    expect(sanitizeSafeUrl('https://blocera.app/docs').valid).toBe(true);
    expect(
      sanitizeSafeUrl('/images/electromagnetism-diagram.jpg', { allowRelativeImage: true }).valid
    ).toBe(true);
    expect(sanitizeSafeUrl('//evil.example.com/x.png', { allowRelativeImage: true }).valid).toBe(
      false
    );
  });
});

describe('Workspace Store Critical User Journeys', () => {
  beforeEach(() => {
    useWorkspaceStore.getState().resetWorkspaceDemoData();
  });

  test('Journey 1-4: creates, edits TipTap JSON, favorites, tags, and deletes pages', () => {
    const store = useWorkspaceStore.getState();
    const initialCount = store.pages.length;

    const created = store.createPage({
      title: 'Thermodynamics Notes',
      notebookId: 'nb-university',
      folderId: 'f-physics',
      pageType: 'Lecture',
      tags: ['Physics'],
    });

    expect(useWorkspaceStore.getState().pages.length).toBe(initialCount + 1);
    expect(created.content.type).toBe('doc');

    useWorkspaceStore.getState().toggleFavoritePage(created.id);
    expect(
      useWorkspaceStore.getState().pages.find((p) => p.id === created.id)?.favorite
    ).toBe(true);

    useWorkspaceStore.getState().bulkAddTagToPages([created.id], 'Finals');
    expect(
      useWorkspaceStore.getState().pages.find((p) => p.id === created.id)?.tags
    ).toContain('Finals');

    useWorkspaceStore.getState().updatePage(created.id, {
      title: 'Thermodynamics — Entropy',
      content: {
        type: 'doc',
        content: [
          { type: 'heading', attrs: { level: 1 }, content: [{ type: 'text', text: 'Carnot Cycle' }] },
          { type: 'paragraph', content: [{ type: 'text', text: 'Efficiency limit theorem.' }] },
        ],
      },
    });
    const updated = useWorkspaceStore.getState().pages.find((p) => p.id === created.id);
    expect(updated?.title).toBe('Thermodynamics — Entropy');
    expect(updated?.preview).toContain('Carnot Cycle');

    useWorkspaceStore.getState().deletePages([created.id]);
    expect(useWorkspaceStore.getState().pages.length).toBe(initialCount);
  });

  test('Journey 5-7: creates notebook, folder, page from template, and records recent searches', () => {
    const store = useWorkspaceStore.getState();
    const nb = store.createNotebook({
      name: 'Robotics Lab',
      icon: 'code-2',
    });
    const folder = store.createFolder({
      name: 'Control Systems',
      notebookId: nb.id,
    });
    const fromTemplate = store.useTemplate(
      'tpl-study-notes',
      'PID Controllers',
      nb.id,
      folder.id
    );

    expect(fromTemplate).not.toBeNull();
    expect(fromTemplate?.notebookName).toBe('Robotics Lab');
    expect(fromTemplate?.folderName).toBe('Control Systems');

    store.addRecentSearch('Maxwell');
    expect(useWorkspaceStore.getState().recentSearches[0]).toBe('Maxwell');
  });

  test('Journey 8-10: manages settings preferences, collaboration invites, team roles, and billing', () => {
    const store = useWorkspaceStore.getState();

    // Settings updates
    store.setTheme('dark');
    store.setAccentLabel('Cobalt');
    store.updateEditorPrefs({ pageWidth: 'wide', confirmBlockDelete: true });
    expect(useWorkspaceStore.getState().theme).toBe('dark');
    expect(useWorkspaceStore.getState().accentLabel).toBe('Cobalt');
    expect(useWorkspaceStore.getState().editorPrefs.pageWidth).toBe('wide');

    // Collaboration invitation
    const beforeInvites = store.pendingInvitations.length;
    store.inviteCollaborator({
      email: 'peer@university.edu',
      target: 'Electromagnetism',
      permission: 'Commenter',
    });
    expect(useWorkspaceStore.getState().pendingInvitations.length).toBe(beforeInvites + 1);

    // Billing & Team actions
    store.setPlan('Team');
    store.inviteTeamMember('designer@blocera.app', 'Editor');
    const addedMember = useWorkspaceStore
      .getState()
      .teamMembers.find((m) => m.email === 'designer@blocera.app');
    expect(addedMember?.role).toBe('Editor');
    expect(useWorkspaceStore.getState().currentPlan).toBe('Team');
  });
});

describe('WorkspaceService Adapters', () => {
  test('mock adapter loads initial snapshot and serializes portable JSON', async () => {
    const mockService = new LocalMockWorkspaceService();
    expect(mockService.mode).toBe('mock-local');
    expect(apiWorkspaceService.mode).toBe('api');

    const snap = await mockService.loadInitialSnapshot();
    expect(snap.notebooks.length).toBeGreaterThanOrEqual(4);
    expect(snap.pages.length).toBeGreaterThanOrEqual(14);
    expect(snap.templates.length).toBe(15);

    const exported = JSON.parse(mockService.exportSnapshotJson(snap)) as {
      sourceMode: string;
      pages: unknown[];
    };
    expect(exported.sourceMode).toBe('mock-local');
    expect(exported.pages.length).toBe(snap.pages.length);
  });
});
