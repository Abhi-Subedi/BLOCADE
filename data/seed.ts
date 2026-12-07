import type { JSONContent } from '@tiptap/core';
import type {
  ActivityEntry,
  CustomTemplate,
  EditorPreferences,
  Folder,
  InvoiceRecord,
  Notebook,
  NotificationPreferences,
  PageDocument,
  PaymentMethodRecord,
  PendingInvitation,
  ReceivedInvitation,
  ReceivedShare,
  SharedItem,
  TeamMember,
  TemplateItem,
  WorkspaceUser,
} from '@/types/blocera';

export const SEED_USER: WorkspaceUser = {
  id: 'u1',
  name: 'Abhinandan',
  username: 'abhinandan.m',
  email: 'abhinandan@blocera.app',
  bio: 'Computer Science student & systems builder organizing study guides, engineering specs, and creator workflows.',
  planLabel: 'Pro Workspace',
};

export const SEED_NOTEBOOKS: Notebook[] = [
  {
    id: 'nb-university',
    slug: 'university',
    name: 'University',
    description:
      'Academic coursework, lab practicals, physics derivations, and semester revision guides.',
    icon: 'graduation-cap',
    createdAt: 'Sep 12, 2025',
    owner: 'Abhinandan',
    lastActivity: '2 hours ago',
  },
  {
    id: 'nb-development',
    slug: 'development',
    name: 'Development',
    description:
      'Software engineering notes, TypeScript architectures, AI systems research, and project specs.',
    icon: 'code-2',
    createdAt: 'Oct 03, 2025',
    owner: 'Abhinandan',
    lastActivity: '5 hours ago',
  },
  {
    id: 'nb-content',
    slug: 'content-creation',
    name: 'Content Creation',
    description:
      'Video scripts, editorial calendars, YouTube production checklists, and newsletter drafts.',
    icon: 'video',
    createdAt: 'Nov 14, 2025',
    owner: 'Abhinandan',
    lastActivity: 'Yesterday',
  },
  {
    id: 'nb-personal',
    slug: 'personal',
    name: 'Personal',
    description:
      'Book notes, startup concepts, personal reading digests, and quarterly goal reviews.',
    icon: 'book-open',
    createdAt: 'Aug 21, 2025',
    owner: 'Abhinandan',
    lastActivity: '3 days ago',
  },
];

export const SEED_FOLDERS: Folder[] = [
  {
    id: 'f-physics',
    slug: 'physics',
    notebookId: 'nb-university',
    name: 'Physics',
    description:
      'Electromagnetism, circuit analysis, wave motion, and modern physics lab documentation.',
    icon: 'atom',
    lastEdited: '2 hours ago',
  },
  {
    id: 'f-math',
    slug: 'mathematics',
    name: 'Mathematics',
    notebookId: 'nb-university',
    description: 'Linear algebra, multivariable calculus, and differential equations notes.',
    icon: 'calculator',
    lastEdited: '2 days ago',
  },
  {
    id: 'f-cs',
    slug: 'computer-science',
    notebookId: 'nb-university',
    name: 'Computer Science',
    description: 'Algorithms, operating systems, distributed consensus, and database internals.',
    icon: 'code-2',
    lastEdited: 'Yesterday',
  },
  {
    id: 'f-english',
    slug: 'english',
    notebookId: 'nb-university',
    name: 'English',
    description: 'Academic writing, rhetoric essays, and vocabulary curation.',
    icon: 'book-open',
    lastEdited: '4 days ago',
  },
  {
    id: 'f-programming',
    slug: 'programming',
    notebookId: 'nb-development',
    name: 'Programming',
    description: 'JavaScript/TypeScript patterns, React server components, and testing notes.',
    icon: 'code-2',
    lastEdited: '5 hours ago',
  },
  {
    id: 'f-ai',
    slug: 'ai-research',
    notebookId: 'nb-development',
    name: 'AI Research',
    description: 'Transformer attention notes, retrieval evaluations, and prompt engineering benchmarks.',
    icon: 'sparkles',
    lastEdited: 'Yesterday',
  },
  {
    id: 'f-projects',
    slug: 'projects',
    notebookId: 'nb-development',
    name: 'Projects',
    description: 'Product specifications, sprint retrospectives, and design system tokens.',
    icon: 'layers',
    lastEdited: '2 days ago',
  },
];

const ELECTROMAGNETISM_DOC: JSONContent = {
  type: 'doc',
  content: [
    {
      type: 'heading',
      attrs: { level: 1 },
      content: [{ type: 'text', text: "Maxwell's Equations & Electromagnetic Induction" }],
    },
    {
      type: 'paragraph',
      content: [
        {
          type: 'text',
          text: 'Classical electromagnetism unifies electric and magnetic phenomena into a single field theory. Changing magnetic flux through a closed conductive loop induces an electromotive force (EMF) proportional to the rate of change.',
        },
      ],
    },
    {
      type: 'callout',
      attrs: {
        tone: 'info',
        title: 'Key Exam Principle — Lenz’s Law',
      },
      content: [
        {
          type: 'paragraph',
          content: [
            {
              type: 'text',
              text: 'The direction of any magnetic induction effect always opposes the change in magnetic flux that produces it, preserving conservation of energy across coupled circuits.',
            },
          ],
        },
      ],
    },
    {
      type: 'heading',
      attrs: { level: 2 },
      content: [{ type: 'text', text: "Faraday's Law of Induction" }],
    },
    {
      type: 'equation',
      attrs: {
        latex: 'ℰ = -N · (dΦ_B / dt) = -∮ E · dl',
        caption: "Integral form relating induced EMF to magnetic flux rate of change",
      },
    },
    {
      type: 'bulletList',
      content: [
        {
          type: 'listItem',
          content: [
            {
              type: 'paragraph',
              content: [
                { type: 'text', marks: [{ type: 'bold' }], text: 'Gauss’s Law for Electricity: ' },
                { type: 'text', text: 'Electric flux out of any closed surface equals enclosed charge divided by permittivity.' },
              ],
            },
          ],
        },
        {
          type: 'listItem',
          content: [
            {
              type: 'paragraph',
              content: [
                { type: 'text', marks: [{ type: 'bold' }], text: 'Gauss’s Law for Magnetism: ' },
                { type: 'text', text: 'Net magnetic flux through any closed surface is zero — no magnetic monopoles exist.' },
              ],
            },
          ],
        },
        {
          type: 'listItem',
          content: [
            {
              type: 'paragraph',
              content: [
                { type: 'text', marks: [{ type: 'bold' }], text: 'Ampère–Maxwell Law: ' },
                { type: 'text', text: 'Both steady conduction currents and time-varying displacement currents generate circulating magnetic fields.' },
              ],
            },
          ],
        },
      ],
    },
    {
      type: 'blockquote',
      content: [
        {
          type: 'paragraph',
          content: [
            {
              type: 'text',
              text: '“We have strong reason to conclude that light itself—including radiant heat and other radiations—is an electromagnetic disturbance in the form of waves propagated through the field.” — James Clerk Maxwell',
            },
          ],
        },
      ],
    },
    {
      type: 'heading',
      attrs: { level: 3 },
      content: [{ type: 'text', text: 'Lab Preparation Checklist' }],
    },
    {
      type: 'taskList',
      content: [
        {
          type: 'taskItem',
          attrs: { checked: true },
          content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Calibrate solenoid coil resistance and DC power supply' }] }],
        },
        {
          type: 'taskItem',
          attrs: { checked: true },
          content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Verify Hall-effect probe zero-offset before measuring B(z)' }] }],
        },
        {
          type: 'taskItem',
          attrs: { checked: false },
          content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Plot peak induced voltage against oscillator frequency (100 Hz – 2 kHz)' }] }],
        },
      ],
    },
    {
      type: 'heading',
      attrs: { level: 2 },
      content: [{ type: 'text', text: "Maxwell's Equations Summary Table" }],
    },
    {
      type: 'table',
      content: [
        {
          type: 'tableRow',
          content: [
            { type: 'tableHeader', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Law' }] }] },
            { type: 'tableHeader', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Differential Form' }] }] },
            { type: 'tableHeader', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Physical Meaning' }] }] },
          ],
        },
        {
          type: 'tableRow',
          content: [
            { type: 'tableCell', content: [{ type: 'paragraph', content: [{ type: 'text', text: "Gauss's Law" }] }] },
            { type: 'tableCell', content: [{ type: 'paragraph', content: [{ type: 'text', text: '∇ · E = ρ / ε₀' }] }] },
            { type: 'tableCell', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Charges act as sources/sinks of electric field' }] }] },
          ],
        },
        {
          type: 'tableRow',
          content: [
            { type: 'tableCell', content: [{ type: 'paragraph', content: [{ type: 'text', text: "Faraday's Law" }] }] },
            { type: 'tableCell', content: [{ type: 'paragraph', content: [{ type: 'text', text: '∇ × E = -∂B / ∂t' }] }] },
            { type: 'tableCell', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Time-varying magnetic fields curl electric fields' }] }] },
          ],
        },
        {
          type: 'tableRow',
          content: [
            { type: 'tableCell', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Ampère–Maxwell' }] }] },
            { type: 'tableCell', content: [{ type: 'paragraph', content: [{ type: 'text', text: '∇ × B = μ₀J + μ₀ε₀(∂E / ∂t)' }] }] },
            { type: 'tableCell', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Currents and changing E-fields induce B-fields' }] }] },
          ],
        },
      ],
    },
    {
      type: 'heading',
      attrs: { level: 3 },
      content: [{ type: 'text', text: 'Numerical Magnetic Flux Estimator (Python)' }],
    },
    {
      type: 'codeBlock',
      attrs: { language: 'python' },
      content: [
        {
          type: 'text',
          text: `import math\n\ndef induced_emf(turns: int, area_m2: float, dB_dt: float) -> float:\n    """Compute induced EMF in volts from uniform flux change."""\n    return -turns * area_m2 * dB_dt\n\nprint(f"Induced EMF: {induced_emf(250, 0.012, 0.45):.3f} V")`,
        },
      ],
    },
    {
      type: 'horizontalRule',
    },
    {
      type: 'paragraph',
      content: [
        {
          type: 'text',
          text: 'Diagram below illustrates radial electric field vectors and circulating magnetic flux lines around a current-carrying solenoid.',
        },
      ],
    },
    {
      type: 'image',
      attrs: {
        src: '/images/electromagnetism-diagram.jpg',
        alt: 'Electromagnetic induction vector field and solenoid coil diagram',
      },
    },
  ],
};

function makeDoc(heading: string, lead: string, bullets: string[], checkItems: string[] = []): JSONContent {
  const nodes: JSONContent[] = [
    { type: 'heading', attrs: { level: 1 }, content: [{ type: 'text', text: heading }] },
    { type: 'paragraph', content: [{ type: 'text', text: lead }] },
    {
      type: 'heading',
      attrs: { level: 2 },
      content: [{ type: 'text', text: 'Core Concepts & Takeaways' }],
    },
    {
      type: 'bulletList',
      content: bullets.map((item) => ({
        type: 'listItem',
        content: [{ type: 'paragraph', content: [{ type: 'text', text: item }] }],
      })),
    },
  ];
  if (checkItems.length > 0) {
    nodes.push({
      type: 'heading',
      attrs: { level: 3 },
      content: [{ type: 'text', text: 'Action Items' }],
    });
    nodes.push({
      type: 'taskList',
      content: checkItems.map((label, idx) => ({
        type: 'taskItem',
        attrs: { checked: idx === 0 },
        content: [{ type: 'paragraph', content: [{ type: 'text', text: label }] }],
      })),
    });
  }
  return { type: 'doc', content: nodes };
}

export const SEED_PAGES: PageDocument[] = [
  {
    id: 'p1',
    title: 'Electromagnetism',
    subtitle: "Maxwell's equations, Faraday's law of induction, and lab calibration notes.",
    preview: "Maxwell's Equations & Faraday's Law of Electromagnetic Induction...",
    notebookId: 'nb-university',
    notebookName: 'University',
    folderId: 'f-physics',
    folderName: 'Physics',
    tags: ['Physics', 'University', 'Exam'],
    pageType: 'Lecture',
    favorite: true,
    editedLabel: '2 hours ago',
    editedOrder: 1,
    createdAt: 'Oct 18, 2025',
    createdOrder: 1,
    lastOpenedLabel: '18 mins ago',
    recentGroup: 'Today',
    author: 'Abhinandan',
    content: ELECTROMAGNETISM_DOC,
    comments: [
      {
        id: 'c1',
        author: 'Neha Patel',
        body: 'Great summary of the Ampère–Maxwell displacement current term. Could we add the cylindrical wire boundary condition?',
        createdAt: '1 hour ago',
      },
      {
        id: 'c2',
        author: 'Abhinandan',
        body: 'Added the numerical flux script and updated the solenoid lab checklist.',
        createdAt: '35 mins ago',
      },
    ],
  },
  {
    id: 'p2',
    title: 'Learning JavaScript',
    subtitle: 'Closures, event loop microtasks, and modern TypeScript strict patterns.',
    preview: 'Closures, Promises, async/await microtasks, and functional composition patterns...',
    notebookId: 'nb-development',
    notebookName: 'Development',
    folderId: 'f-programming',
    folderName: 'Programming',
    tags: ['JavaScript', 'Development'],
    pageType: 'Reference',
    favorite: true,
    editedLabel: '5 hours ago',
    editedOrder: 2,
    createdAt: 'Oct 15, 2025',
    createdOrder: 2,
    lastOpenedLabel: '2 hours ago',
    recentGroup: 'Today',
    author: 'Abhinandan',
    content: makeDoc(
      'Modern JavaScript & Async Execution',
      'Understanding the V8 call stack, microtask queue priority, and lexical closures is essential for predictable React and Node.js applications.',
      [
        'Promises and queueMicrotask run before the next macrotask timer tick.',
        'Lexical closures capture bindings by reference, enabling encapsulated module factories.',
        'Prefer immutable updates and structured error boundaries for async data flows.',
      ],
      ['Benchmark Promise.allSettled batching', 'Review WeakMap caching patterns']
    ),
    comments: [],
  },
  {
    id: 'p3',
    title: 'AI Research Notes',
    subtitle: 'Attention scaling laws, hybrid retrieval, and evaluation rubrics.',
    preview: 'Sparse vs dense retrieval, FlashAttention memory tiling, and context window benchmarks...',
    notebookId: 'nb-development',
    notebookName: 'Development',
    folderId: 'f-ai',
    folderName: 'AI Research',
    tags: ['AI', 'Research'],
    pageType: 'Notes',
    favorite: true,
    editedLabel: 'Yesterday',
    editedOrder: 3,
    createdAt: 'Oct 12, 2025',
    createdOrder: 3,
    lastOpenedLabel: 'Yesterday at 6:40 PM',
    recentGroup: 'Yesterday',
    author: 'Abhinandan',
    content: makeDoc(
      'Retrieval-Augmented Generation & Evaluation Notes',
      'Notes from recent papers comparing hybrid BM25 + dense vector embeddings with late-interaction reranking.',
      [
        'Reciprocal Rank Fusion (RRF) consistently improves top-5 recall over single retrievers.',
        'Chunk overlap between 10–15% preserves cross-sentence entity references.',
        'Automated rubric grading reduces variance on multi-step synthesis evaluations.',
      ],
      ['Log latency metrics on 1k document corpus', 'Compare cosine vs dot-product normalization']
    ),
    comments: [],
  },
  {
    id: 'p4',
    title: "Kirchhoff's Laws",
    subtitle: 'Node current conservation and loop voltage mesh equations.',
    preview: 'KCL junction rule, KVL loop polarity conventions, and Wheatstone bridge derivation...',
    notebookId: 'nb-university',
    notebookName: 'University',
    folderId: 'f-physics',
    folderName: 'Physics',
    tags: ['Physics', 'Circuits'],
    pageType: 'Lecture',
    favorite: true,
    editedLabel: 'Yesterday',
    editedOrder: 4,
    createdAt: 'Oct 10, 2025',
    createdOrder: 4,
    lastOpenedLabel: 'Yesterday at 3:15 PM',
    recentGroup: 'Yesterday',
    author: 'Abhinandan',
    content: makeDoc(
      "Kirchhoff's Circuit Laws",
      'Conservation of charge at circuit nodes (KCL) and conservation of energy around closed loops (KVL) solve multi-source linear networks.',
      [
        'Sum of currents entering a junction equals sum of currents leaving the junction.',
        'Algebraic sum of potential differences around any closed loop equals zero.',
        'Mesh current analysis minimizes simultaneous equations for planar circuits.',
      ]
    ),
    comments: [],
  },
  {
    id: 'p5',
    title: 'Meter Bridge',
    subtitle: 'Lab procedure for determining unknown wire resistance via null deflection.',
    preview: 'Practical setup using balanced Wheatstone ratio R_x = R · l / (100 - l)...',
    notebookId: 'nb-university',
    notebookName: 'University',
    folderId: 'f-physics',
    folderName: 'Physics',
    tags: ['Physics', 'Lab'],
    pageType: 'Practical',
    favorite: false,
    editedLabel: '2 days ago',
    editedOrder: 5,
    createdAt: 'Oct 08, 2025',
    createdOrder: 5,
    lastOpenedLabel: '2 days ago',
    recentGroup: 'Earlier this week',
    author: 'Abhinandan',
    content: makeDoc(
      'Meter Bridge Practical Manual',
      'Experimental determination of unknown wire resistance and specific resistivity using a 1-meter uniform manganin wire.',
      [
        'Ensure thick copper strips have negligible contact resistance.',
        'Target balance point near 40–60 cm to minimize end-error percentage uncertainty.',
        'Repeat readings after interchanging unknown resistor and resistance box.',
      ],
      ['Record ambient lab temperature', 'Compute mean resistivity with ± error bounds']
    ),
    comments: [],
  },
  {
    id: 'p6',
    title: 'Potentiometer',
    subtitle: 'Null-method EMF comparison and internal cell resistance measurement.',
    preview: 'Why potentiometers draw zero current at null balance vs standard voltmeters...',
    notebookId: 'nb-university',
    notebookName: 'University',
    folderId: 'f-physics',
    folderName: 'Physics',
    tags: ['Physics', 'Lab'],
    pageType: 'Practical',
    favorite: false,
    editedLabel: '3 days ago',
    editedOrder: 6,
    createdAt: 'Oct 06, 2025',
    createdOrder: 6,
    lastOpenedLabel: '3 days ago',
    recentGroup: 'Earlier this week',
    author: 'Abhinandan',
    content: makeDoc(
      'Potentiometer Internal Resistance Experiment',
      'A potentiometer achieves infinite effective resistance at the null point, giving true open-circuit EMF measurements.',
      [
        'Potential gradient k = V / L must remain strictly constant during a run.',
        'Driver cell EMF must exceed the test cell EMF to locate a valid balance length.',
      ]
    ),
    comments: [],
  },
  {
    id: 'p7',
    title: 'Wave Motion',
    subtitle: 'Traveling sinusoidal waves, superposition, and standing wave harmonics.',
    preview: 'Phase velocity, group velocity, boundary reflections, and resonance tubes...',
    notebookId: 'nb-university',
    notebookName: 'University',
    folderId: 'f-physics',
    folderName: 'Physics',
    tags: ['Physics', 'University'],
    pageType: 'Lecture',
    favorite: false,
    editedLabel: '4 days ago',
    editedOrder: 7,
    createdAt: 'Oct 04, 2025',
    createdOrder: 7,
    lastOpenedLabel: '4 days ago',
    recentGroup: 'Earlier this week',
    author: 'Abhinandan',
    content: makeDoc(
      'Wave Equation & Standing Harmonics',
      'Mechanical and electromagnetic waves satisfy the second-order linear wave equation connecting spatial curvature and temporal acceleration.',
      [
        'Transverse wave speed on a taut string depends on tension T and linear mass density μ.',
        'Constructive interference occurs at path differences of integer wavelengths.',
      ]
    ),
    comments: [],
  },
  {
    id: 'p8',
    title: 'Modern Physics',
    subtitle: 'Photoelectric effect, de Broglie matter waves, and Bohr quantization.',
    preview: 'Planck energy quanta, work function threshold frequency, and Compton shift...',
    notebookId: 'nb-university',
    notebookName: 'University',
    folderId: 'f-physics',
    folderName: 'Physics',
    tags: ['Physics', 'Quantum'],
    pageType: 'Reference',
    favorite: false,
    editedLabel: '5 days ago',
    editedOrder: 8,
    createdAt: 'Oct 02, 2025',
    createdOrder: 8,
    lastOpenedLabel: '5 days ago',
    recentGroup: 'Earlier this week',
    author: 'Abhinandan',
    content: makeDoc(
      'Foundations of Quantum Physics',
      'Experimental anomalies at the turn of the 20th century revealed quantized energy exchange and wave-particle duality.',
      [
        'Stopping potential depends linearly on incident photon frequency, independent of intensity.',
        'de Broglie wavelength λ = h / p predicts electron diffraction in crystal lattices.',
      ]
    ),
    comments: [],
  },
  {
    id: 'p9',
    title: 'YouTube Content Strategy',
    subtitle: 'Q1 upload cadence, hook retention formulas, and production pipeline.',
    preview: 'Weekly technical deep-dive videos, thumbnail A/B matrix, and script outline...',
    notebookId: 'nb-content',
    notebookName: 'Content Creation',
    folderId: null,
    folderName: 'General',
    tags: ['Content', 'Video'],
    pageType: 'Strategy',
    favorite: true,
    editedLabel: 'Yesterday',
    editedOrder: 9,
    createdAt: 'Sep 29, 2025',
    createdOrder: 9,
    lastOpenedLabel: 'Yesterday at 11:20 AM',
    recentGroup: 'Yesterday',
    author: 'Abhinandan',
    content: makeDoc(
      'YouTube Editorial & Growth Playbook',
      'Structured workflow from topic validation and 30-second hook scripting to post-publish retention audits.',
      [
        'Lead every technical video with the concrete problem and finished artifact in the first 25 seconds.',
        'Batch B-roll diagrams and screen recordings on Thursdays.',
      ],
      ['Draft next 3 episode titles', 'Finalize Figma thumbnail grid']
    ),
    comments: [],
  },
  {
    id: 'p10',
    title: 'Product Development',
    subtitle: 'Blocera v2 block architecture, keyboard shortcuts, and API boundaries.',
    preview: 'Structured JSON document schema, slash menu ergonomics, and autosave lifecycle...',
    notebookId: 'nb-development',
    notebookName: 'Development',
    folderId: 'f-projects',
    folderName: 'Projects',
    tags: ['Product', 'Architecture'],
    pageType: 'Strategy',
    favorite: true,
    editedLabel: '3 hours ago',
    editedOrder: 10,
    createdAt: 'Sep 25, 2025',
    createdOrder: 10,
    lastOpenedLabel: '1 hour ago',
    recentGroup: 'Today',
    author: 'Abhinandan',
    content: makeDoc(
      'Blocera Workspace Architecture Spec',
      'Technical roadmap detailing ProseMirror JSON persistence, role-based sharing boundaries, and keyboard-first navigation.',
      [
        'Store documents as versionable TipTap JSON trees rather than raw HTML strings.',
        'Keep optimistic client edits clearly separated from server save confirmations.',
      ]
    ),
    comments: [],
  },
  {
    id: 'p11',
    title: 'Startup Ideas',
    subtitle: 'Developer tooling, local-first knowledge graphs, and campus workflows.',
    preview: 'Problem interviews, pricing hypotheses, and weekend prototype milestones...',
    notebookId: 'nb-personal',
    notebookName: 'Personal',
    folderId: null,
    folderName: 'General',
    tags: ['Ideas', 'Personal'],
    pageType: 'Notes',
    favorite: false,
    editedLabel: '6 days ago',
    editedOrder: 11,
    createdAt: 'Sep 20, 2025',
    createdOrder: 11,
    lastOpenedLabel: '6 days ago',
    recentGroup: 'Earlier this week',
    author: 'Abhinandan',
    content: makeDoc(
      'Startup & Product Opportunity Log',
      'Curated problem statements observed across student labs and small engineering teams.',
      [
        'Automated syllabus-to-study-schedule planner with spaced repetition.',
        'Lightweight engineering decision record (ADR) hub synced with Git pull requests.',
      ]
    ),
    comments: [],
  },
  {
    id: 'p12',
    title: 'Linear Algebra — Eigenvalues',
    subtitle: 'Characteristic polynomials, diagonalization, and spectral theorem.',
    preview: 'Ax = λx geometric interpretation, orthogonal eigenvectors, and SVD preview...',
    notebookId: 'nb-university',
    notebookName: 'University',
    folderId: 'f-math',
    folderName: 'Mathematics',
    tags: ['Mathematics', 'University'],
    pageType: 'Lecture',
    favorite: false,
    editedLabel: '3 days ago',
    editedOrder: 12,
    createdAt: 'Sep 18, 2025',
    createdOrder: 12,
    lastOpenedLabel: '3 days ago',
    recentGroup: 'Earlier this week',
    author: 'Abhinandan',
    content: makeDoc(
      'Eigenvalues, Eigenvectors & Spectral Decomposition',
      'Eigenvectors identify invariant subspaces under linear transformations, simplifying matrix powers and dynamical systems.',
      [
        'Real symmetric matrices always admit an orthonormal eigenbasis.',
        'Trace equals the sum of eigenvalues; determinant equals their product.',
      ]
    ),
    comments: [],
  },
  {
    id: 'p13',
    title: 'Operating Systems — Scheduling',
    subtitle: 'CFS, round-robin quantum trade-offs, and priority inversion.',
    preview: 'CPU burst estimation, multi-level feedback queues, and context switch overhead...',
    notebookId: 'nb-university',
    notebookName: 'University',
    folderId: 'f-cs',
    folderName: 'Computer Science',
    tags: ['CS', 'Systems'],
    pageType: 'Lecture',
    favorite: false,
    editedLabel: 'Yesterday',
    editedOrder: 13,
    createdAt: 'Sep 16, 2025',
    createdOrder: 13,
    lastOpenedLabel: 'Yesterday at 9:00 AM',
    recentGroup: 'Yesterday',
    author: 'Abhinandan',
    content: makeDoc(
      'Process Scheduling & Thread Concurrency',
      'Comparing latency-oriented interactive schedulers against throughput-oriented batch queues.',
      [
        'Completely Fair Scheduler (CFS) tracks virtual runtime via a red-black tree.',
        'Priority inheritance mitigates unbounded priority inversion on shared mutexes.',
      ]
    ),
    comments: [],
  },
  {
    id: 'p14',
    title: 'English Rhetoric & Essays',
    subtitle: 'Argumentation structures, concise technical prose, and citation style.',
    preview: 'Claim-evidence-warrant framework, active voice edits, and seminar prep...',
    notebookId: 'nb-university',
    notebookName: 'University',
    folderId: 'f-english',
    folderName: 'English',
    tags: ['Writing', 'University'],
    pageType: 'Notes',
    favorite: false,
    editedLabel: '4 days ago',
    editedOrder: 14,
    createdAt: 'Sep 14, 2025',
    createdOrder: 14,
    lastOpenedLabel: '4 days ago',
    recentGroup: 'Earlier this week',
    author: 'Abhinandan',
    content: makeDoc(
      'Analytical Essay Structure Notes',
      'Techniques for sharpening thesis statements and eliminating passive filler in academic papers.',
      [
        'Open each paragraph with an explicit analytical claim rather than plot summary.',
        'Vary sentence cadence between concise assertions and supporting evidence.',
      ]
    ),
    comments: [],
  },
];

export const SEED_TEMPLATES: TemplateItem[] = [
  {
    id: 'tpl-project-planner',
    name: 'Project Planner',
    category: 'Productivity',
    description: 'Comprehensive roadmap with goals, milestone timeline, task checklist, and stakeholder table.',
    icon: 'kanban',
    author: 'Blocera Team',
    popularScore: 99,
    recentAddedOrder: 1,
    recentUsedOrder: 1,
    favorite: true,
    previewHeading: 'Q2 Product Launch Roadmap',
    blockTypesSummary: 'Headings · Callout · Checklist · Table',
    content: makeDoc(
      'Project Planner',
      'Define project objectives, success metrics, sprint milestones, and owners in one unified document.',
      [
        'Objective: Deliver reliable v1 milestone on schedule.',
        'Key Results: < 1% error rate, 95% test coverage on core flows.',
      ],
      ['Finalize product scope and dependencies', 'Assign milestone leads', 'Schedule weekly sync']
    ),
  },
  {
    id: 'tpl-weekly-review',
    name: 'Weekly Review',
    category: 'Productivity',
    description: 'Reflect on wins, blockers, energy levels, and top 3 priorities for the upcoming week.',
    icon: 'calendar-check',
    author: 'Blocera Team',
    popularScore: 94,
    recentAddedOrder: 3,
    recentUsedOrder: 2,
    favorite: true,
    previewHeading: 'Weekly Reflection & Priorities',
    blockTypesSummary: 'Headings · Checklist · Quote',
    content: makeDoc(
      'Weekly Review',
      'Structured end-of-week retrospective to clear mental clutter and lock in next week’s focus.',
      ['Biggest wins this week', 'Friction points to eliminate', 'Key lessons learned'],
      ['Top priority #1 for Monday', 'Clear inbox and unread notes', 'Block deep-work hours']
    ),
  },
  {
    id: 'tpl-meeting-notes',
    name: 'Meeting Notes',
    category: 'Productivity',
    description: 'Capture agenda items, attendees, key decisions, and assigned follow-up actions.',
    icon: 'users',
    author: 'Blocera Team',
    popularScore: 96,
    recentAddedOrder: 2,
    recentUsedOrder: 3,
    favorite: false,
    previewHeading: 'Weekly Engineering Sync',
    blockTypesSummary: 'Headings · Bullets · Checklist',
    content: makeDoc(
      'Meeting Notes',
      'Attendees, timebox agenda, documented decisions, and clear owner action items.',
      ['Agenda Item 1: Architecture review', 'Decision: Adopt unified token schema'],
      ['Share summary notes with stakeholders', 'Open tracking tickets for action items']
    ),
  },
  {
    id: 'tpl-study-notes',
    name: 'Study Notes',
    category: 'Education',
    description: 'Cornell-inspired lecture breakdown with key definitions, formulas, and exam revision cues.',
    icon: 'graduation-cap',
    author: 'Blocera Education',
    popularScore: 92,
    recentAddedOrder: 4,
    recentUsedOrder: 4,
    favorite: true,
    previewHeading: 'Lecture Summary & Formula Sheet',
    blockTypesSummary: 'Headings · Callout · Equation · Checklist',
    content: makeDoc(
      'Lecture Study Notes',
      'Organize core theorems, worked examples, and active-recall practice questions.',
      ['Core definition & intuition', 'Boundary conditions and edge cases'],
      ['Solve 5 end-of-chapter problems', 'Review flashcards within 48 hours']
    ),
  },
  {
    id: 'tpl-lab-report',
    name: 'Lab Report',
    category: 'Education',
    description: 'Structured experimental hypothesis, apparatus, observation table, and error analysis.',
    icon: 'flask-conical',
    author: 'Blocera Education',
    popularScore: 84,
    recentAddedOrder: 8,
    recentUsedOrder: 9,
    favorite: false,
    previewHeading: 'Experimental Physics Lab Report',
    blockTypesSummary: 'Headings · Table · Equation',
    content: makeDoc(
      'Laboratory Experiment Report',
      'Standard scientific write-up covering aim, methodology, measurements, and uncertainty calculation.',
      ['Hypothesis & theoretical background', 'Apparatus & calibration steps', 'Error propagation summary']
    ),
  },
  {
    id: 'tpl-exam-prep',
    name: 'Exam Prep Tracker',
    category: 'Education',
    description: 'Track syllabus topics, confidence scores, past paper scores, and revision sprints.',
    icon: 'book-open',
    author: 'Blocera Education',
    popularScore: 88,
    recentAddedOrder: 7,
    recentUsedOrder: 7,
    favorite: false,
    previewHeading: 'Finals Revision Matrix',
    blockTypesSummary: 'Headings · Checklist · Table',
    content: makeDoc(
      'Exam Revision Tracker',
      'Prioritize weak syllabus units and track timed mock paper performance.',
      ['High-weight syllabus chapters', 'Formulas requiring memorization'],
      ['Complete 2024 past paper under timed conditions', 'Review mistakes log']
    ),
  },
  {
    id: 'tpl-dev-docs',
    name: 'Developer Documentation',
    category: 'Development',
    description: 'API reference, architecture overview, environment setup, and code snippets.',
    icon: 'code-2',
    author: 'Blocera Engineering',
    popularScore: 95,
    recentAddedOrder: 5,
    recentUsedOrder: 5,
    favorite: true,
    previewHeading: 'Service Architecture & API Spec',
    blockTypesSummary: 'Headings · Code Block · Table · Callout',
    content: makeDoc(
      'Technical Documentation',
      'Clear onboarding guide, system invariants, endpoint contracts, and local verification commands.',
      ['Architecture overview & data flow', 'Environment variables & secrets handling', 'Deployment checklist'],
      ['Verify type-check and build pipeline', 'Document error status codes']
    ),
  },
  {
    id: 'tpl-adr',
    name: 'Architecture Decision Record',
    category: 'Development',
    description: 'Document technical context, considered alternatives, and trade-offs for key decisions.',
    icon: 'git-branch',
    author: 'Blocera Engineering',
    popularScore: 86,
    recentAddedOrder: 10,
    recentUsedOrder: 11,
    favorite: false,
    previewHeading: 'ADR-014: Structured JSON Editor State',
    blockTypesSummary: 'Headings · Callout · Bullets',
    content: makeDoc(
      'Architecture Decision Record',
      'Status: Accepted · Capture rationale and operational consequences before committing major changes.',
      ['Context & problem statement', 'Options considered and trade-offs', 'Consequences & migration plan']
    ),
  },
  {
    id: 'tpl-bug-triage',
    name: 'Bug Triage & Postmortem',
    category: 'Development',
    description: 'Incident timeline, root cause analysis, mitigation steps, and follow-up safeguards.',
    icon: 'bug',
    author: 'Blocera Engineering',
    popularScore: 82,
    recentAddedOrder: 12,
    recentUsedOrder: 12,
    favorite: false,
    previewHeading: 'Incident Postmortem Template',
    blockTypesSummary: 'Headings · Bullets · Checklist',
    content: makeDoc(
      'Incident Postmortem',
      'Blameless analysis of customer impact, timeline, root cause, and preventive action items.',
      ['Impact summary & affected routes', 'Root cause trace', 'Detection & recovery timeline'],
      ['Add regression unit test', 'Update monitoring alert threshold']
    ),
  },
  {
    id: 'tpl-content-calendar',
    name: 'Content Calendar',
    category: 'Content Creation',
    description: 'Plan videos, articles, publish dates, distribution channels, and sponsorship status.',
    icon: 'calendar',
    author: 'Creator Studio',
    popularScore: 91,
    recentAddedOrder: 6,
    recentUsedOrder: 6,
    favorite: false,
    previewHeading: 'Monthly Publishing Pipeline',
    blockTypesSummary: 'Headings · Table · Checklist',
    content: makeDoc(
      'Content Calendar',
      'Coordinate ideation, scripting, editing, and multi-platform distribution on a single canvas.',
      ['Core audience themes for this month', 'Cross-promotion channels'],
      ['Finalize thumbnail variations', 'Schedule newsletter companion post']
    ),
  },
  {
    id: 'tpl-video-script',
    name: 'YouTube Video Script',
    category: 'Content Creation',
    description: 'Hook, retention beats, B-roll cues, spoken script, and sponsor callout blocks.',
    icon: 'video',
    author: 'Creator Studio',
    popularScore: 89,
    recentAddedOrder: 9,
    recentUsedOrder: 8,
    favorite: false,
    previewHeading: 'Episode Script & Shot List',
    blockTypesSummary: 'Headings · Quote · Checklist',
    content: makeDoc(
      'Video Production Script',
      'Structure your opening hook, demonstration chapters, and closing call-to-action.',
      ['0:00–0:30 Hook & outcome promise', '0:30–4:00 Deep-dive walkthrough', '4:00–5:30 Summary & CTA'],
      ['Record clean A-roll voiceover', 'Export 1080p screen captures']
    ),
  },
  {
    id: 'tpl-research-notes',
    name: 'Research Notes',
    category: 'Business',
    description: 'Synthesize user interviews, market benchmarks, and competitive insights cleanly.',
    icon: 'microscope',
    author: 'Blocera Strategy',
    popularScore: 90,
    recentAddedOrder: 11,
    recentUsedOrder: 10,
    favorite: false,
    previewHeading: 'Customer Discovery Synthesis',
    blockTypesSummary: 'Headings · Quote · Bullets · Table',
    content: makeDoc(
      'Research Synthesis Notes',
      'Aggregate qualitative interview quotes, quantitative signals, and actionable product hypotheses.',
      ['Key user pain points', 'Emerging behavioral patterns', 'Recommended next experiments']
    ),
  },
  {
    id: 'tpl-okr-brief',
    name: 'Quarterly OKR Brief',
    category: 'Business',
    description: 'Align company objectives, measurable key results, and weekly confidence check-ins.',
    icon: 'target',
    author: 'Blocera Strategy',
    popularScore: 85,
    recentAddedOrder: 13,
    recentUsedOrder: 13,
    favorite: false,
    previewHeading: 'Q1 Team Objectives & Key Results',
    blockTypesSummary: 'Headings · Checklist · Table',
    content: makeDoc(
      'Quarterly OKR Brief',
      'Clear measurable targets connecting engineering delivery to customer adoption.',
      ['Objective 1: Improve editor speed and reliability', 'Objective 2: Grow active team workspaces']
    ),
  },
  {
    id: 'tpl-reading-digest',
    name: 'Book & Reading Digest',
    category: 'Personal',
    description: 'Capture chapter summaries, favorite quotes, and practical takeaways from books.',
    icon: 'book-marked',
    author: 'Blocera Community',
    popularScore: 87,
    recentAddedOrder: 14,
    recentUsedOrder: 14,
    favorite: false,
    previewHeading: 'Book Highlights & Takeaways',
    blockTypesSummary: 'Headings · Quote · Bullets',
    content: makeDoc(
      'Book & Reading Digest',
      'Distill non-fiction chapters into memorable mental models and everyday habits.',
      ['Core thesis in 3 sentences', 'Memorable passages and citations', 'How to apply this week']
    ),
  },
  {
    id: 'tpl-daily-journal',
    name: 'Daily Focus & Journal',
    category: 'Personal',
    description: 'Minimal morning intention, gratitude log, and evening shutdown checklist.',
    icon: 'sun',
    author: 'Blocera Community',
    popularScore: 83,
    recentAddedOrder: 15,
    recentUsedOrder: 15,
    favorite: false,
    previewHeading: 'Daily Clarity Canvas',
    blockTypesSummary: 'Headings · Checklist · Quote',
    content: makeDoc(
      'Daily Focus & Reflection',
      'Start the day with one non-negotiable goal and close with a calm review.',
      ['Morning intention & focus block', 'Evening reflection & gratitude'],
      ['Complete primary deep-work session', 'Plan tomorrow’s first task']
    ),
  },
];

export const SEED_CUSTOM_TEMPLATES: CustomTemplate[] = [
  {
    id: 'ctpl-1',
    name: 'Physics Lab Pre-Read',
    category: 'Education',
    description: 'My standard checklist for circuit theory labs with uncertainty table.',
    updatedLabel: '3 days ago',
    uses: 8,
    content: makeDoc(
      'Physics Lab Pre-Read',
      'Pre-lab apparatus verification and error bound setup.',
      ['Circuit schematic verification', 'Zero-error calibration'],
      ['Prepare raw data table', 'Verify unit conversions']
    ),
  },
  {
    id: 'ctpl-2',
    name: 'Sprint Spec Template',
    category: 'Development',
    description: 'Feature brief with scope boundaries, edge cases, and QA checks.',
    updatedLabel: 'Last week',
    uses: 14,
    content: makeDoc(
      'Feature Sprint Spec',
      'Problem statement, UX states, API contracts, and rollout criteria.',
      ['In-scope deliverables', 'Explicit non-goals', 'Error & loading state handling'],
      ['TypeScript strict check', 'Responsive verification']
    ),
  },
];

export const SEED_SHARED_ITEMS: SharedItem[] = [
  {
    id: 'sh-1',
    title: 'Electromagnetism',
    kind: 'page',
    sharedWith: 'Neha Patel, Physics Study Group',
    permission: 'Editor',
    sharedDate: 'Oct 18, 2025',
    lastActivity: '1 hour ago',
    linkAccess: 'restricted',
  },
  {
    id: 'sh-2',
    title: 'Product Development',
    kind: 'page',
    sharedWith: 'Rohan Verma, Alex Chen',
    permission: 'Admin',
    sharedDate: 'Oct 14, 2025',
    lastActivity: '3 hours ago',
    linkAccess: 'restricted',
  },
  {
    id: 'sh-3',
    title: 'University',
    kind: 'notebook',
    sharedWith: 'Neha Patel',
    permission: 'Viewer',
    sharedDate: 'Oct 02, 2025',
    lastActivity: 'Yesterday',
    linkAccess: 'restricted',
  },
  {
    id: 'sh-4',
    title: 'YouTube Content Strategy',
    kind: 'page',
    sharedWith: 'Maya Lin',
    permission: 'Commenter',
    sharedDate: 'Sep 29, 2025',
    lastActivity: '2 days ago',
    linkAccess: 'anyone',
  },
];

export const SEED_RECEIVED_SHARES: ReceivedShare[] = [
  {
    id: 'rsh-1',
    pageId: 'p1',
    title: 'Electromagnetism',
    ownerName: 'Neha Patel',
    permission: 'Editor',
    sharedDate: 'Oct 18, 2025',
    lastEdited: '2 hours ago',
  },
  {
    id: 'rsh-2',
    pageId: 'p3',
    title: 'AI Research Notes',
    ownerName: 'Alex Chen',
    permission: 'Commenter',
    sharedDate: 'Oct 15, 2025',
    lastEdited: 'Yesterday',
  },
  {
    id: 'rsh-3',
    pageId: 'p10',
    title: 'Product Development',
    ownerName: 'Rohan Verma',
    permission: 'Viewer',
    sharedDate: 'Oct 11, 2025',
    lastEdited: '3 hours ago',
  },
];

export const SEED_PENDING_INVITATIONS: PendingInvitation[] = [
  {
    id: 'inv-1',
    email: 'kabir.sharma@university.edu',
    target: 'Electromagnetism',
    permission: 'Commenter',
    sentDate: 'Oct 19, 2025',
  },
  {
    id: 'inv-2',
    email: 'elena.rossi@studio.io',
    target: 'YouTube Content Strategy',
    permission: 'Editor',
    sentDate: 'Oct 17, 2025',
  },
];

export const SEED_RECEIVED_INVITATIONS: ReceivedInvitation[] = [
  {
    id: 'rinv-1',
    workspaceOrItem: 'Distributed Systems Seminar Notes',
    invitedBy: 'Prof. Arvind Rao',
    permission: 'Editor',
  },
];

export const SEED_TEAM_MEMBERS: TeamMember[] = [
  { id: 'tm-1', name: 'Abhinandan', email: 'abhinandan@blocera.app', role: 'Owner', status: 'Active' },
  { id: 'tm-2', name: 'Rohan Verma', email: 'rohan@blocera.app', role: 'Admin', status: 'Active' },
  { id: 'tm-3', name: 'Neha Patel', email: 'neha@blocera.app', role: 'Editor', status: 'Active' },
  { id: 'tm-4', name: 'Maya Lin', email: 'maya@blocera.app', role: 'Commenter', status: 'Active' },
  { id: 'tm-5', name: 'Alex Chen', email: 'alex@blocera.app', role: 'Viewer', status: 'Active' },
];

export const SEED_INVOICES: InvoiceRecord[] = [
  { id: 'INV-2025-10', date: 'Oct 01, 2025', description: 'Blocera Pro — Monthly (5 seats)', amount: '$15.00', status: 'Paid' },
  { id: 'INV-2025-09', date: 'Sep 01, 2025', description: 'Blocera Pro — Monthly (5 seats)', amount: '$15.00', status: 'Paid' },
  { id: 'INV-2025-08', date: 'Aug 01, 2025', description: 'Blocera Pro — Monthly (3 seats)', amount: '$15.00', status: 'Paid' },
  { id: 'INV-2025-07', date: 'Jul 01, 2025', description: 'Workspace Add-on Credit', amount: '$5.00', status: 'Refunded' },
];

export const SEED_PAYMENT_METHODS: PaymentMethodRecord[] = [
  {
    id: 'pm-1',
    brand: 'Visa',
    last4: '4242',
    expiry: '08/28',
    isDefault: true,
    cardholder: 'Abhinandan',
  },
];

export const SEED_ACTIVITY: ActivityEntry[] = [
  {
    id: 'act-1',
    actionText: 'Updated equations and lab checklist in',
    targetName: 'Electromagnetism',
    timeLabel: '18 mins ago',
    notebookId: 'nb-university',
    folderId: 'f-physics',
    isRecentHighlight: true,
  },
  {
    id: 'act-2',
    actionText: 'Added architecture notes to',
    targetName: 'Product Development',
    timeLabel: '3 hours ago',
    notebookId: 'nb-development',
    folderId: 'f-projects',
    isRecentHighlight: true,
  },
  {
    id: 'act-3',
    actionText: 'Neha Patel commented on',
    targetName: 'Electromagnetism',
    timeLabel: '1 hour ago',
    notebookId: 'nb-university',
    folderId: 'f-physics',
  },
  {
    id: 'act-4',
    actionText: 'Starred page',
    targetName: 'Learning JavaScript',
    timeLabel: '5 hours ago',
    notebookId: 'nb-development',
    folderId: 'f-programming',
  },
  {
    id: 'act-5',
    actionText: 'Created draft outline in',
    targetName: 'YouTube Content Strategy',
    timeLabel: 'Yesterday',
    notebookId: 'nb-content',
  },
];

export const DEFAULT_EDITOR_PREFS: EditorPreferences = {
  fontSize: 'medium',
  textStyle: 'sans',
  pageWidth: 'standard',
  defaultLocation: 'University / Physics',
  spellcheck: true,
  enterCreatesBlock: true,
  showBlockHandles: true,
  enableSlashCommands: true,
  enableMarkdownShortcuts: true,
  confirmBlockDelete: false,
};

export const DEFAULT_NOTIFICATION_PREFS: NotificationPreferences = {
  inAppMentions: true,
  inAppComments: true,
  inAppInvitations: true,
  inAppWorkspaceUpdates: true,
  inAppCollabActivity: true,
  emailImportant: true,
  emailWeeklySummary: true,
  emailAnnouncements: false,
  emailSecurity: true,
};
