import { createHash, randomUUID } from 'node:crypto';
import { and, desc, eq, sql } from 'drizzle-orm';
import type { Database, Transaction } from '../src/platform/database/client';
import * as s from '../src/platform/database/schema';
import { roles, type Role } from '../src/platform/permissions/roles';

/** Marks every invented record, so none can be mistaken for a real one. */
const label = 'SAMPLE';
const currency = 'NGN';
const fee = 1_000_000n; // An invented amount. ICF Nigeria has not decided any fee (D02).
const at = (date: string) => new Date(`${date}T09:00:00Z`);
const sha256 = (text: string) => createHash('sha256').update(text).digest('hex');

function one<T>(rows: T[]): T {
  const [row] = rows;
  if (!row) throw new Error('Expected one row');
  return row;
}

export function assertSampleDataAllowed(environment: string): void {
  if (environment !== 'development' && environment !== 'test')
    throw new Error(`Refusing to create sample data in ${environment}`);
}

/** One account per role. Existing accounts are left alone. Returns how many were created. */
export async function createSampleAccounts(db: Database, passwordHash: string): Promise<number> {
  let created = 0;
  for (const role of roles) {
    const email = `${role.replaceAll('_', '-')}@example.test`;
    const found = await db.select({ id: s.user.id }).from(s.user).where(eq(s.user.email, email));
    if (found.length) continue;
    await db.transaction(async (tx) => {
      const id = randomUUID();
      const name = `Synthetic ${role.replaceAll('_', ' ')}`;
      await tx.insert(s.user).values({ id, name, email, emailVerified: true });
      await tx.insert(s.account).values({
        id: randomUUID(),
        accountId: id,
        providerId: 'credential',
        userId: id,
        password: passwordHash,
      });
      await tx
        .insert(s.roleAssignment)
        .values({ userId: id, role, grantReason: 'Synthetic seed data' });
    });
    created += 1;
  }
  return created;
}

/** Invented records for each edge case, all or nothing. Returns false if they already exist. */
export async function createSampleRecords(db: Database): Promise<boolean> {
  return db.transaction(async (tx) => {
    const found = await tx
      .select({ id: s.member.id })
      .from(s.member)
      .where(eq(s.member.chapterId, `${label}-0001`));
    if (found.length) return false;

    const staff = await sampleStaff(tx);
    const members = await sampleMembers(tx, staff);
    await sampleIdentity(tx, staff, members);
    await sampleApplications(tx, staff, members.dayo, members.hauwa);
    await sampleImport(tx, staff, members);
    await sampleHistory(tx, staff, members);
    await sampleRegister(tx, staff, members);
    await sampleFinance(tx, staff, members);
    await sampleEvents(tx, staff, members);
    await sampleGovernance(tx, staff);
    await sampleAccess(tx, staff, members);
    await sampleNotices(tx, staff);
    await tx.insert(s.notification).values({
      dedupeKey: `${label}-welcome-1`,
      kind: 'membership.welcome',
      recipientUserId: staff.member,
      targetType: 'member',
      targetId: members.ada,
      status: 'cancelled',
      settledAt: new Date(),
    });
    await tx
      .insert(s.optionalMessageChoice)
      .values({ userId: staff.member, agreed: false, wording: `${label} wording` });
    const asked = one(
      await tx
        .insert(s.privacyRequest)
        .values({ userId: staff.member, kind: 'copy', details: `${label} request` })
        .returning(),
    );
    await tx
      .insert(s.privacyRequestStep)
      .values({ requestId: asked.id, status: 'received', actorId: staff.member });
    await tx.insert(s.auditEvent).values({
      action: 'sample_data.created',
      targetType: 'database',
      targetId: 'local',
      reason: 'Invented records for development and tests',
    });
    return true;
  });
}

type Staff = Record<Role, string>;

async function sampleStaff(tx: Transaction): Promise<Staff> {
  const staff = {} as Staff;
  for (const role of roles) {
    const email = `${role.replaceAll('_', '-')}@example.test`;
    staff[role] = one(await tx.select().from(s.user).where(eq(s.user.email, email))).id;
  }
  return staff;
}

async function approve(
  tx: Transaction,
  kind: (typeof s.approvalKinds)[number],
  requestedBy: string,
  approvers: [string, Role][],
  requiredApprovals = Math.max(approvers.length, 1),
) {
  const request = one(
    await tx
      .insert(s.approvalRequest)
      .values({ kind, requestedBy, requiredApprovals, reason: `${label} request` })
      .returning(),
  );
  return {
    id: request.id,
    /** Call once the content is attached: the database refuses content added after a decision. */
    decide: async () => {
      for (const [decidedBy, actingRole] of approvers)
        await tx.insert(s.approvalDecision).values({
          requestId: request.id,
          decidedBy,
          actingRole,
          decision: 'approved',
          reason: `${label} approval`,
        });
    },
  };
}

async function sampleFile(
  tx: Transaction,
  name: string,
  uploadedBy: string,
  kind?: typeof s.storedFile.$inferInsert.kind,
) {
  // Details only. There is no file behind them until storage exists (P09).
  const values = {
    kind,
    storageKey: `sample/${name}`,
    originalName: name,
    contentType: 'application/pdf',
    byteSize: 1,
    sha256: sha256(name),
    uploadedBy,
  };
  return one(await tx.insert(s.storedFile).values(values).returning()).id;
}

/** A change to a member record, asked for by one person and approved by another. */
async function approvedChange(
  tx: Transaction,
  requestedBy: string,
  approver: [string, Role],
  values: Omit<typeof s.memberRequest.$inferInsert, 'approvalRequestId'>,
  apply: (requestId: string) => Promise<unknown>,
) {
  const approval = await approve(tx, 'member_change', requestedBy, [approver]);
  const { id } = one(
    await tx
      .insert(s.memberRequest)
      .values({ ...values, approvalRequestId: approval.id })
      .returning(),
  );
  await approval.decide();
  await apply(id);
  await tx
    .update(s.memberRequest)
    .set({ settledAt: new Date(), appliedAt: new Date() })
    .where(eq(s.memberRequest.id, id));
}

async function sampleMembers(tx: Transaction, staff: Staff) {
  type Status = (typeof s.chapterStatuses)[number];
  const create = async (
    name: string,
    number: number | null,
    history: [string, Status][],
    userId?: string,
  ) => {
    const { id } = one(
      await tx
        .insert(s.member)
        .values({
          userId,
          chapterId: number ? `${label}-${String(number).padStart(4, '0')}` : null,
          fullName: `${name} Example`,
          contactEmail: `${name.toLowerCase()}@example.test`,
        })
        .returning(),
    );
    let fromStatus: Status | null = null;
    for (const [date, toStatus] of history) {
      const change = {
        memberId: id,
        fromStatus,
        toStatus,
        reason: `${label} history`,
        actorId: staff.membership_director,
        changedAt: at(date),
      };
      // Suspending and closing need the President.
      if (fromStatus && (toStatus === 'suspended' || toStatus === 'closed'))
        await approvedChange(
          tx,
          staff.membership_director,
          [staff.president, 'president'],
          { kind: 'chapter_status', memberId: id, oldValue: fromStatus, value: toStatus },
          (requestId) =>
            tx
              .insert(s.chapterStatusChange)
              .values({ ...change, actorId: staff.president, requestId }),
        );
      else await tx.insert(s.chapterStatusChange).values(change);
      fromStatus = toStatus;
    }
    return id;
  };

  const members = {
    // Linked to the member account, with a verified Global ID and a paid invoice.
    ada: await create('Ada', 1, [['2025-01-10', 'active']], staff.member),
    // Active without a Global ID, and has paid only part.
    bayo: await create('Bayo', 2, [['2025-01-10', 'active']]),
    // Came from the old list as lapsed. sampleFinance renews the record.
    chidi: await create('Chidi', 3, [['2025-02-01', 'lapsed']]),
    // The applicant account: no Chapter ID yet, and an unverified claim.
    dayo: await create('Dayo', null, [['2025-03-01', 'pending']], staff.applicant),
    efe: await create('Efe', 5, [
      ['2024-01-10', 'active'],
      ['2025-02-01', 'suspended'],
    ]),
    // Closed, but keeps the Chapter ID for good.
    funmi: await create('Funmi', 6, [
      ['2024-01-10', 'lapsed'],
      ['2024-06-10', 'closed'],
    ]),
    // Global membership ended during an active chapter term, and has paid twice.
    gozie: await create('Gozie', 7, [['2025-01-10', 'active']]),
    // Applied, was approved and paid. sampleFinance activates the record.
    hauwa: await create('Hauwa', 8, [['2025-03-03', 'pending']]),
  };

  await tx.insert(s.memberProfile).values({
    memberId: members.ada,
    city: 'Sample City',
    country: 'NG',
    showInDirectory: true,
  });
  await tx.insert(s.affiliationClaim).values([
    { memberId: members.ada, globalId: `${label}-G1`, submittedBy: staff.member },
    { memberId: members.dayo, globalId: `${label}-G4`, submittedBy: staff.applicant },
  ]);
  const verified = { evidence: `${label} evidence`, verifiedBy: staff.membership_director };
  await tx
    .insert(s.verifiedGlobalId)
    .values({ ...verified, memberId: members.ada, globalId: `${label}-G1` });
  await tx
    .insert(s.verifiedCredential)
    .values({ ...verified, memberId: members.ada, credential: `${label} credential` });
  const check = { source: `${label} report`, recordedBy: staff.membership_support };
  await tx.insert(s.globalStatusCheck).values([
    { ...check, memberId: members.ada, status: 'valid', validUntil: '2026-03-31' },
    { ...check, memberId: members.dayo, status: 'claimed' },
    { ...check, memberId: members.efe, status: 'unclear' },
    { ...check, memberId: members.gozie, status: 'valid', recordedAt: at('2025-01-10') },
    { ...check, memberId: members.gozie, status: 'expired', recordedAt: at('2025-04-01') },
    ...[members.bayo, members.chidi, members.funmi, members.hauwa].map((memberId) => ({
      ...check,
      memberId,
      status: 'not_claimed' as const,
    })),
  ]);
  const term = { tierCode: label, startsOn: '2025-01-01', endsOn: '2025-12-31' };
  await tx.insert(s.membershipTerm).values([
    { ...term, memberId: members.ada, startsOn: '2024-01-01', endsOn: '2024-12-31' },
    { ...term, memberId: members.ada },
    // Covers today, so that the member account opens the member area.
    {
      ...term,
      memberId: members.ada,
      startsOn: `${new Date().getUTCFullYear()}-01-01`,
      endsOn: `${new Date().getUTCFullYear() + 1}-01-31`,
    },
    { ...term, memberId: members.bayo },
    { ...term, memberId: members.efe, endedEarlyOn: '2025-02-01', endReason: `${label} ending` },
    { ...term, memberId: members.gozie },
  ]);
  return members;
}

/** A joined duplicate, a request that waits, an open invitation and a cancelled change of address. */
async function sampleIdentity(tx: Transaction, staff: Staff, members: Members) {
  const twin = one(
    await tx
      .insert(s.member)
      .values({ fullName: 'Bayo B. Example', contactEmail: 'bayo.b@example.test' })
      .returning(),
  );
  const step = { memberId: twin.id, reason: `${label} history` };
  await tx
    .insert(s.chapterStatusChange)
    .values({ ...step, toStatus: 'pending', changedAt: at('2025-02-01') });
  await approvedChange(
    tx,
    staff.membership_support,
    [staff.membership_director, 'membership_director'],
    { kind: 'merge', memberId: members.bayo, otherMemberId: twin.id, basis: 'document' },
    async (requestId) => {
      await tx.insert(s.memberMerge).values({
        requestId,
        memberId: members.bayo,
        duplicateMemberId: twin.id,
        accountMoved: false,
      });
      await tx.insert(s.chapterStatusChange).values({
        ...step,
        fromStatus: 'pending',
        toStatus: 'closed',
        actorId: staff.membership_director,
        changedAt: at('2025-02-02'),
      });
    },
  );
  const waiting = await approve(tx, 'member_change', staff.membership_support, []);
  await tx.insert(s.memberRequest).values({
    approvalRequestId: waiting.id,
    kind: 'global_id',
    memberId: members.bayo,
    value: `${label}-G2`,
    validUntil: '2025-12-31',
    evidenceOn: '2025-02-01',
  });
  const invited = randomUUID();
  await tx
    .insert(s.user)
    .values({ id: invited, name: 'Gozie Example', email: 'gozie@example.test' });
  await tx.insert(s.memberInvite).values({
    memberId: members.gozie,
    userId: invited,
    reason: `${label} invitation`,
    invitedBy: staff.membership_director,
    expiresAt: new Date(Date.now() + 14 * 86_400_000),
  });
  await tx.insert(s.activationRequest).values({
    userId: staff.member,
    fullName: `${label} request for an account`,
  });
  // Already sent, so its words are erased.
  await tx.insert(s.supportRequest).values({ category: 'other', erasedAt: new Date() });
  await tx.insert(s.contactEnquiry).values({ category: 'general', erasedAt: new Date() });
  // Of a page that does not exist, so the website never shows them.
  await tx.insert(s.websiteDraft).values({ page: 'sample', words: {}, savedBy: staff.it_admin });
  await tx
    .insert(s.websiteVersion)
    .values({ page: 'sample', version: 1, words: {}, publishedBy: staff.it_admin });
  // Of today, because the first day in the table is the day on which counting began.
  await tx.insert(s.pageView).values({
    day: sql`(now() at time zone 'Africa/Lagos')::date`,
    page: '/sample',
    device: 'phone',
    source: 'direct',
    views: 1,
  });
  // A picture that never finished its check, so no page can show it.
  const picture = one(
    await tx
      .insert(s.storedFile)
      .values({
        kind: 'website_picture',
        storageKey: `files/website_picture/${randomUUID()}`,
        originalName: 'sample.png',
        contentType: 'image/png',
        byteSize: 1,
        sha256: '0'.repeat(64),
        uploadedBy: staff.it_admin,
      })
      .returning(),
  );
  await tx.insert(s.websitePicture).values({ fileId: picture.id, description: `${label} picture` });
  const change = one(
    await tx
      .insert(s.emailChange)
      .values({
        userId: staff.member,
        oldEmail: 'member@example.test',
        newEmail: 'member.new@example.test',
        expiresAt: new Date(Date.now() + 86_400_000),
      })
      .returning(),
  );
  await tx
    .update(s.emailChange)
    .set({ result: 'cancelled', settledAt: new Date() })
    .where(eq(s.emailChange.id, change.id));
}

async function sampleApplications(tx: Transaction, staff: Staff, dayo: string, hauwa: string) {
  type Status = (typeof s.applicationStatuses)[number];
  const paths: Status[][] = [
    ['draft'],
    ['draft', 'submitted'],
    ['draft', 'submitted', 'information_requested'],
    ['draft', 'submitted', 'approved'],
    ['draft', 'submitted', 'declined'],
    ['draft', 'withdrawn'],
  ];
  for (const [index, path] of paths.entries()) {
    const last = path.at(-1)!;
    // The submitted one belongs to the applicant account. The others cannot sign in.
    let applicant = staff.applicant;
    if (last !== 'submitted') {
      applicant = randomUUID();
      await tx.insert(s.user).values({
        id: applicant,
        name: `Applicant ${index + 1} Example`,
        email: `applicant-${index + 1}@example.test`,
      });
    }
    const { id } = one(
      await tx
        .insert(s.application)
        .values({
          reference: `${label}-APP-${index + 1}`,
          applicantUserId: applicant,
          memberId: last === 'submitted' ? dayo : last === 'approved' ? hauwa : null,
          answers: { note: `${label} answer` },
        })
        .returning(),
    );
    const evidence = one(
      await tx
        .insert(s.applicationEvidence)
        .values({
          applicationId: id,
          fileId: await sampleFile(tx, `application-${index + 1}.pdf`, applicant),
          kind: label,
          submittedBy: applicant,
        })
        .returning(),
    );
    if (path.includes('submitted'))
      await tx
        .insert(s.applicationDeclaration)
        .values(
          s.declarations.map((statement) => ({ applicationId: id, statement, wording: label })),
        );
    if (last === 'submitted')
      await tx
        .insert(s.applicationMatch)
        .values({ applicationId: id, memberId: dayo, reasons: ['name'] });
    for (const [step, toStatus] of path.entries()) {
      if (step === 0) continue;
      if (toStatus === 'submitted')
        await tx.insert(s.applicationVersion).values({
          applicationId: id,
          version: 1,
          answers: { note: `${label} answer` },
          fileIds: [evidence.fileId],
          accurateWording: label,
          sentAt: at('2025-03-02'),
        });
      const own = toStatus === 'submitted' || toStatus === 'withdrawn';
      await tx.insert(s.applicationChange).values({
        applicationId: id,
        fromStatus: path[step - 1]!,
        toStatus,
        actorId: own ? applicant : staff.membership_director,
        reason: `${label} reason`,
        changedAt: new Date(at('2025-03-01').getTime() + step * 86_400_000),
      });
    }
    if (last === 'submitted')
      await tx.insert(s.applicationAssignment).values({
        applicationId: id,
        assignedTo: staff.membership_support,
        assignedBy: staff.membership_director,
      });
    if (last === 'approved' || last === 'declined')
      await tx.insert(s.evidenceReview).values({
        evidenceId: evidence.id,
        outcome: last === 'approved' ? 'accepted' : 'rejected',
        reason: `${label} review`,
        reviewedBy: staff.membership_support,
      });
  }
}

type Members = Awaited<ReturnType<typeof sampleMembers>>;

/** An approved Master List: one row that changed nothing and one that was left out. */
async function sampleImport(tx: Transaction, staff: Staff, members: Members) {
  const name = 'master-list.csv';
  const file = one(
    await tx
      .insert(s.storedFile)
      .values({
        kind: 'import_source',
        storageKey: `sample/${name}`,
        originalName: name,
        contentType: 'text/csv',
        byteSize: 1,
        sha256: sha256(name),
        uploadedBy: staff.membership_support,
      })
      .returning(),
  );
  const batch = one(
    await tx
      .insert(s.importBatch)
      .values({
        reference: `${label}-IMP-1`,
        source: 'master_list',
        fileId: file.id,
        fileSha256: file.sha256,
        versionLabel: `${label} version`,
        fileDate: '2025-01-31',
        uploadedBy: staff.membership_support,
        createdAt: at('2025-02-01'),
      })
      .returning(),
  );
  const move = (status: 'checking' | 'review' | 'committed') =>
    tx.update(s.importBatch).set({ status }).where(eq(s.importBatch.id, batch.id));
  const check = one(
    await tx
      .insert(s.importCheck)
      .values({
        importId: batch.id,
        number: 1,
        columns: { chapterId: 'Chapter ID', fullName: 'Name' },
        ignored: ['Notes'],
        dateFormat: 'ymd',
        requestedBy: staff.membership_support,
      })
      .returning(),
  );
  await move('checking');
  const row = { checkId: check.id, notes: [], candidates: [] };
  const [same, twin] = await tx
    .insert(s.importRow)
    .values([
      {
        ...row,
        rowNumber: 2,
        data: { chapterId: `${label}-0001`, fullName: 'Ada Example' },
        result: 'no_change',
        reasons: [],
        memberId: members.ada,
      },
      {
        ...row,
        rowNumber: 3,
        data: { chapterId: `${label}-0099`, fullName: 'Bayo Example' },
        result: 'duplicate',
        reasons: ['may_be_known'],
        candidates: [{ memberId: members.bayo, reasons: ['name'], confidence: 'low' }],
      },
    ])
    .returning();
  await move('review');
  await tx.insert(s.importRowDecision).values({
    rowId: twin!.id,
    decision: 'leave_out',
    reason: `${label} reason`,
    decidedBy: staff.membership_director,
  });
  const commit = one(
    await tx
      .insert(s.importCommit)
      .values({
        importId: batch.id,
        checkId: check.id,
        reason: `${label} approval`,
        approvedBy: staff.membership_director,
      })
      .returning(),
  );
  await tx.insert(s.importRowOutcome).values([
    { rowId: same!.id, commitId: commit.id, outcome: 'no_change', memberId: members.ada },
    { rowId: twin!.id, commitId: commit.id, outcome: 'left_out', why: 'decided' },
  ]);
  await move('committed');
}

/** One payment and one balance from before the portal, each from its own approved file. */
const samplePerson = { chapterId: `${label}-0001`, fullName: 'Ada Example' };
const sampleAmount = 1_000_000n;

/** One checked file of old money, with one row about Ada. The caller approves it. */
async function sampleMoneyFile(
  tx: Transaction,
  staff: Staff,
  members: Members,
  file: {
    number: number;
    source: (typeof s.importSources)[number];
    columns: Record<string, string>;
    data: Record<string, string>;
    /** What the source says it holds. */
    stated: number;
    /** Money without an owner. */
    nobody?: boolean;
  },
) {
  const { number, source, columns, data, stated, nobody = false } = file;
  const name = `${source.replace('_', '-')}.csv`;
  const stored = one(
    await tx
      .insert(s.storedFile)
      .values({
        kind: 'history_source',
        storageKey: `sample/${name}`,
        originalName: name,
        contentType: 'text/csv',
        byteSize: 1,
        sha256: sha256(name),
        uploadedBy: staff.finance_support,
      })
      .returning(),
  );
  const batch = one(
    await tx
      .insert(s.importBatch)
      .values({
        reference: `${label}-IMP-${number}`,
        source,
        fileId: stored.id,
        fileSha256: stored.sha256,
        versionLabel: `${label} version`,
        fileDate: '2023-12-31',
        uploadedBy: staff.finance_support,
        createdAt: at('2025-02-01'),
      })
      .returning(),
  );
  const move = (status: 'checking' | 'review' | 'committed') =>
    tx.update(s.importBatch).set({ status }).where(eq(s.importBatch.id, batch.id));
  const checkId = one(
    await tx
      .insert(s.importCheck)
      .values({
        importId: batch.id,
        number: 1,
        columns: { ...columns, chapterId: 'Chapter ID', fullName: 'Name' },
        ignored: [],
        dateFormat: 'ymd',
        positiveMeans: source === 'opening_balance' ? 'owes' : null,
        currency,
        requestedBy: staff.finance_support,
      })
      .returning(),
  ).id;
  await move('checking');
  const row = one(
    await tx
      .insert(s.importRow)
      .values({
        checkId,
        rowNumber: 2,
        data: nobody ? data : { ...data, ...samplePerson },
        result: nobody ? 'held' : 'ready',
        reasons: nobody ? ['still_open'] : [],
        notes: [],
        candidates: [],
        memberId: nobody ? null : members.ada,
      })
      .returning(),
  );
  await tx
    .insert(s.importReport)
    .values({ checkId, headingRow: 1, rows: 1, emptyRows: 0, resultSha256: sha256(name) });
  await tx
    .insert(s.importControl)
    .values({ checkId, currency, rows: stated, amountMinor: BigInt(stated) * sampleAmount });
  const total = { checkId, period: '2023', currency, rows: 1, amountMinor: sampleAmount };
  await tx.insert(s.importTotal).values({ ...total, stage: 'file' });
  await move('review');
  return {
    name,
    checkId,
    fields: { rowId: row.id, amountMinor: sampleAmount, currency },
    approve: async (approvedBy: string) =>
      one(
        await tx
          .insert(s.importCommit)
          .values({ importId: batch.id, checkId, reason: `${label} approval`, approvedBy })
          .returning(),
      ).id,
    finish: async (commitId: string, outcome: (typeof s.importOutcomes)[number]) => {
      await tx
        .insert(s.importTotal)
        .values((['added', 'after'] as const).map((stage) => ({ ...total, stage })));
      await tx
        .insert(s.importRowOutcome)
        .values({ rowId: row.id, commitId, outcome, memberId: nobody ? null : members.ada });
      await move('committed');
    },
  };
}

/** One payment and one balance from before the portal, added the way the import does it. */
async function sampleHistory(tx: Transaction, staff: Staff, members: Members) {
  const files = [
    {
      source: 'payment_history',
      columns: { sourceReference: 'Reference', paidOn: 'Date', amount: 'Amount' },
      data: { sourceReference: `${label}-OLD-1`, paidOn: '2023-01-31', amount: '10,000.00' },
      outcome: 'payment_recorded',
    },
    {
      source: 'opening_balance',
      columns: { amount: 'Balance' },
      data: { amount: '10,000.00' },
      outcome: 'balance_recorded',
    },
  ] as const;
  for (const [index, { source, columns, data, outcome }] of files.entries()) {
    // The source said two rows and one was found, so somebody had to explain it.
    const file = await sampleMoneyFile(tx, staff, members, {
      number: index + 2,
      source,
      columns,
      data,
      stated: 2,
    });
    await tx.insert(s.importExplanation).values({
      checkId: file.checkId,
      difference: sha256(`${file.name} difference`),
      reason: `${label} explanation`,
      explainedBy: staff.finance_support,
    });
    const commit = await file.approve(staff.finance_director);
    const record = { ...file.fields, memberId: members.ada };
    if (source === 'payment_history')
      await tx.insert(s.earlierPayment).values({
        ...record,
        sourceReference: data.sourceReference,
        paidOn: '2023-01-31',
        receiptNumber: `${label}-OLD-R1`,
      });
    else await tx.insert(s.openingBalance).values({ ...record, asAt: '2023-12-31' });
    await file.finish(commit, outcome);
  }
}

/** An invented interim register for 2023: one renewal, paid in full, and one transfer without an owner. */
async function sampleRegister(tx: Transaction, staff: Staff, members: Members) {
  const [amount, paidOn] = ['10,000.00', '2023-01-31'];
  const file = (
    number: number,
    source: (typeof s.importSources)[number],
    data: Record<string, string>,
    nobody = false,
  ) =>
    sampleMoneyFile(tx, staff, members, {
      number,
      source,
      columns: Object.fromEntries(Object.keys(data).map((field) => [field, field])),
      data,
      stated: 1,
      nobody,
    });
  const renewalReference = `${label}-REN-1`;
  const sheets = [
    await file(4, 'interim_renewals', { renewalReference, amount, paidOn }),
    await file(5, 'interim_payments', {
      sourceReference: `${label}-PAY-R1`,
      renewalReference,
      amount,
      paidOn,
    }),
    await file(6, 'interim_unmatched', { sourceReference: `${label}-UNM-1`, amount, paidOn }, true),
  ] as const;
  const [renewals, payments, unmatched] = sheets;
  const approval = await approve(tx, 'interim_register', staff.finance_support, [
    [staff.finance_director, 'finance_director'],
    [staff.membership_director, 'membership_director'],
  ]);
  const requestId = one(
    await tx
      .insert(s.registerRequest)
      .values({
        approvalRequestId: approval.id,
        renewalYear: 2023,
        renewalsCheckId: renewals.checkId,
        paymentsCheckId: payments.checkId,
        unmatchedCheckId: unmatched.checkId,
        contents: sha256('sample register'),
      })
      .returning(),
  ).id;
  await approval.decide();
  const commits: string[] = [];
  for (const sheet of sheets) commits.push(await sheet.approve(staff.membership_director));
  const renewal = one(
    await tx
      .insert(s.interimRenewal)
      .values({
        ...renewals.fields,
        requestId,
        memberId: members.ada,
        renewalYear: 2023,
        renewalReference,
        tier: `${label} tier`,
        confirmedOn: paidOn,
      })
      .returning(),
  );
  await tx.insert(s.interimPayment).values({
    ...payments.fields,
    requestId,
    renewalId: renewal.id,
    sourceReference: `${label}-PAY-R1`,
    bankReference: `${label}-REGISTER-1`,
    paidOn,
    receiptNumber: `${label}-R23-1`,
  });
  await tx.insert(s.interimUnmatched).values({
    ...unmatched.fields,
    requestId,
    sourceReference: `${label}-UNM-1`,
    paidOn,
    refundRequested: false,
  });
  const outcomes = ['renewal_recorded', 'payment_recorded', 'unmatched_listed'] as const;
  for (const [index, sheet] of sheets.entries())
    await sheet.finish(commits[index]!, outcomes[index]!);
}

async function sampleFinance(tx: Transaction, staff: Staff, members: Members) {
  const nextYear = new Date().getUTCFullYear() + 1;
  const dueOn = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Lagos' }).format(
    new Date(Date.now() + 30 * 86_400_000),
  );
  const board: [string, Role][] = [
    [staff.finance_director, 'finance_director'],
    [staff.president, 'president'],
  ];
  const schedule = one(
    await tx
      .insert(s.feeSchedule)
      .values({
        name: `${label} fees, not real`,
        version: 1,
        currency,
        effectiveFrom: '2025-01-01',
        renewalYear: 2025,
        termStartsOn: '2025-01-01',
        termEndsOn: '2025-12-31',
        dueDays: 30,
        draftedBy: staff.finance_director,
      })
      .returning(),
  );
  const rule = one(
    await tx
      .insert(s.feeRule)
      .values({
        scheduleId: schedule.id,
        code: label,
        purpose: 'membership',
        description: `${label} membership fee, not real`,
        amountMinor: fee,
        tierCode: label,
        tierName: `${label} tier, not real`,
        globalStatuses: ['not_claimed', 'valid', 'expired'],
      })
      .returning(),
  );
  const renewalRule = one(
    await tx
      .insert(s.feeRule)
      .values({
        scheduleId: schedule.id,
        code: `${label}-RENEWAL`,
        purpose: 'renewal',
        description: `${label} renewal fee, not real`,
        amountMinor: fee,
        tierCode: label,
        tierName: rule.tierName,
        globalStatuses: rule.globalStatuses,
      })
      .returning(),
  );
  // Not dues, so paying it never changes a membership.
  const workshop = one(
    await tx
      .insert(s.feeRule)
      .values({
        scheduleId: schedule.id,
        code: `${label}-OTHER`,
        purpose: 'other',
        description: `${label} workshop, not real`,
        amountMinor: fee,
      })
      .returning(),
  );
  const feeApproval = await approve(tx, 'fee_schedule', staff.finance_director, [
    [staff.president, 'president'],
  ]);
  const thisSchedule = eq(s.feeSchedule.id, schedule.id);
  await tx.update(s.feeSchedule).set({ approvalRequestId: feeApproval.id }).where(thisSchedule);
  await feeApproval.decide();
  await tx
    .update(s.feeSchedule)
    .set({ status: 'approved', approvedAt: new Date() })
    .where(thisSchedule);
  const cycleApproval = await approve(tx, 'renewal_cycle', staff.membership_director, [
    [staff.president, 'president'],
  ]);
  const cycle = one(
    await tx
      .insert(s.renewalCycle)
      .values({
        renewalYear: 2025,
        version: 1,
        feeScheduleId: schedule.id,
        opensOn: '2025-01-01',
        graceEndsOn: '2025-02-28',
        remindOn: ['2025-01-20', '2025-02-10'],
        draftedBy: staff.membership_director,
      })
      .returning(),
  );
  const thisCycle = eq(s.renewalCycle.id, cycle.id);
  await tx.update(s.renewalCycle).set({ approvalRequestId: cycleApproval.id }).where(thisCycle);
  await cycleApproval.decide();
  await tx
    .update(s.renewalCycle)
    .set({ status: 'approved', approvedAt: new Date() })
    .where(thisCycle);
  await tx.insert(s.feeSchedule).values({
    name: schedule.name,
    version: 2,
    currency,
    effectiveFrom: `${nextYear}-01-01`,
    renewalYear: nextYear,
    termStartsOn: `${nextYear}-01-01`,
    termEndsOn: `${nextYear}-12-31`,
    dueDays: 30,
    draftedBy: staff.finance_director,
  });

  const organisation = one(
    await tx
      .insert(s.payer)
      .values({ kind: 'organisation', name: 'Example Sponsor', email: 'sponsor@example.test' })
      .returning(),
  );
  const invoiceFor = async (
    memberId: string,
    name: string,
    kind: 'dues' | 'renewal' | 'other',
    more: Partial<typeof s.invoice.$inferInsert> = {},
  ) => {
    const person = one(await tx.select().from(s.member).where(eq(s.member.id, memberId)));
    const [finding] = await tx
      .select()
      .from(s.globalStatusCheck)
      .where(eq(s.globalStatusCheck.memberId, memberId))
      .orderBy(desc(s.globalStatusCheck.recordedAt));
    const line = { dues: rule, renewal: renewalRule, other: workshop }[kind];
    const { id } = one(
      await tx
        .insert(s.invoice)
        .values({
          reference: `${label}-INV-${name}`,
          memberId,
          feeScheduleId: schedule.id,
          currency,
          totalMinor: fee,
          dueOn,
          beneficiaryName: person.fullName,
          beneficiaryChapterId: person.chapterId,
          payerName: person.fullName,
          createdBy: staff.finance_director,
          ...(kind !== 'other' && {
            periodLabel: `${label} 2025`,
            renewalYear: 2025,
            termStartsOn: '2025-01-01',
            termEndsOn: '2025-12-31',
            tierCode: rule.tierCode,
            tierName: rule.tierName,
            globalStatus: finding!.status as 'not_claimed' | 'valid' | 'expired',
            globalStatusCheckId: finding!.id,
          }),
          ...more,
        })
        .returning(),
    );
    await tx.insert(s.invoiceLine).values({
      invoiceId: id,
      position: 1,
      purpose: line.purpose,
      feeRuleId: line.id,
      description: line.description,
      unitMinor: fee,
      amountMinor: fee,
    });
    return id;
  };
  const issue = async (id: string) => {
    await tx
      .update(s.invoice)
      .set({ status: 'issued', issuedAt: new Date(), issuedBy: staff.finance_director })
      .where(eq(s.invoice.id, id));
    return id;
  };
  const issued = async (...details: Parameters<typeof invoiceFor>) =>
    issue(await invoiceFor(...details));

  const paid = await issued(members.ada, 'PAID', 'dues');
  const part = await issued(members.bayo, 'PART', 'dues');
  const overpaid = await issued(members.gozie, 'OVERPAID', 'dues');
  const refunded = await issued(members.efe, 'REFUNDED', 'other');
  const exempt = await issued(members.funmi, 'EXEMPT', 'dues');
  const sponsored = await issued(members.chidi, 'SPONSORED', 'renewal', {
    payerId: organisation.id,
    payerName: organisation.name,
  });
  const joined = await issued(members.hauwa, 'NEW', 'dues');
  const wrong = await issued(members.chidi, 'VOID', 'other');
  await tx
    .update(s.invoice)
    .set({
      status: 'void',
      voidedAt: new Date(),
      voidedBy: staff.finance_director,
      voidReason: `${label} mistake`,
    })
    .where(eq(s.invoice.id, wrong));
  const due = await issued(members.chidi, 'DUE', 'other', { replacesInvoiceId: wrong });
  await invoiceFor(members.bayo, 'DRAFT', 'other');

  // Bank: a clear transfer, two unclear ones, one nobody has claimed and one provider payout.
  const statement = one(
    await tx
      .insert(s.bankStatement)
      .values({
        fileSha256: sha256('sample statement'),
        accountLabel: `${label} account`,
        currency,
        startsOn: '2025-01-01',
        endsOn: '2025-01-31',
        openingMinor: 0n,
        closingMinor: 6_280_000n,
        importedBy: staff.finance_director,
      })
      .returning(),
  );
  const entries: Record<string, string> = {};
  for (const [index, [name, amountMinor]] of (
    [
      ['CLEAR', 400_000n],
      ['UNCLEAR', 2n * fee],
      ['WAITING', fee],
      ['UNMATCHED', 900_000n],
      ['PAYOUT', 1_980_000n],
    ] as const
  ).entries())
    entries[name] = one(
      await tx
        .insert(s.bankEntry)
        .values({
          statementId: statement.id,
          lineNumber: index + 1,
          externalKey: `${label}-BANK-${name}`,
          bookedOn: '2025-01-15',
          amountMinor,
          currency,
          narration: `${label} ${name.toLowerCase()}`,
        })
        .returning(),
    ).id;

  const pay = async (
    name: string,
    details: Pick<typeof s.payment.$inferInsert, 'channel' | 'amountMinor'> &
      Partial<typeof s.payment.$inferInsert>,
    invoices: [string, bigint][],
  ) => {
    const payment = one(
      await tx
        .insert(s.payment)
        .values({
          reference: `${label}-PAY-${name}`,
          provider: 'sample_bank',
          externalReference: `${label}-BANK-${name}`,
          currency,
          paidAt: at('2025-01-15'),
          verifiedAt: at('2025-01-16'),
          recordedBy: staff.finance_director,
          ...details,
        })
        .returning(),
    );
    const allocations: string[] = [];
    for (const [invoiceId, amountMinor] of invoices) {
      const allocated = one(
        await tx
          .insert(s.allocation)
          .values({ paymentId: payment.id, invoiceId, amountMinor, currency })
          .returning(),
      );
      allocations.push(allocated.id);
      await tx.insert(s.receipt).values({
        reference: `${label}-RCT-${name}-${allocations.length}`,
        allocationId: allocated.id,
      });
    }
    return { id: payment.id, allocations };
  };
  /** As the portal does it: an attempt starts empty, and the answer of the provider follows. */
  const attemptOnline = async (
    reference: string,
    invoiceId: string,
    status: 'verified' | 'failed' | 'mismatched',
    settledAt: Date,
  ) => {
    const { id } = one(
      await tx
        .insert(s.paymentAttempt)
        .values({
          invoiceId,
          provider: 'sample_gateway',
          providerReference: reference,
          amountMinor: fee,
          currency,
          startedBy: staff.finance_director,
          payerName: `${label} payer`,
          beneficiaryName: `${label} beneficiary`,
          purpose: `${label} dues`,
          expiresAt: settledAt,
        })
        .returning(),
    );
    await tx
      .update(s.paymentAttempt)
      .set({
        status,
        settledAt,
        ...(status !== 'failed' && {
          reportedMinor: status === 'verified' ? fee : fee + 1n,
          reportedCurrency: currency,
        }),
      })
      .where(eq(s.paymentAttempt.id, id));
    return id;
  };
  const payOnline = async (name: string, invoiceId: string) => {
    const reference = `${label}-GW-${name}`;
    const attemptId = await attemptOnline(reference, invoiceId, 'verified', at('2025-01-15'));
    const online = {
      channel: 'gateway',
      provider: 'sample_gateway',
      externalReference: reference,
      attemptId,
      amountMinor: fee,
    } as const;
    return { ...(await pay(name, online, [[invoiceId, fee]])), attemptId };
  };

  const first = await payOnline('PAID', paid);
  const joining = await payOnline('NEW', joined);
  const [approved] = await tx
    .select()
    .from(s.application)
    .where(eq(s.application.memberId, members.hauwa));
  const term = one(
    await tx
      .insert(s.membershipTerm)
      .values({
        memberId: members.hauwa,
        tierCode: rule.tierCode!,
        startsOn: '2025-01-01',
        endsOn: '2025-12-31',
      })
      .returning(),
  );
  await tx.insert(s.membershipActivation).values({
    memberId: members.hauwa,
    invoiceId: joined,
    applicationId: approved!.id,
    termId: term.id,
    settledMinor: fee,
    currency,
  });
  await tx.insert(s.chapterStatusChange).values({
    memberId: members.hauwa,
    fromStatus: 'pending',
    toStatus: 'active',
    reason: `${label} activation`,
    changedAt: new Date(),
  });
  const second = await payOnline('TWICE-1', overpaid);
  await payOnline('TWICE-2', overpaid);
  const returned = await payOnline('REFUNDED', refunded);
  await attemptOnline(`${label}-GW-FAILED`, part, 'failed', at('2025-01-14'));
  const notice = one(
    await tx
      .insert(s.providerEvent)
      .values({
        provider: 'sample_gateway',
        eventKey: `${label}-EVENT-1`,
        kind: 'payment',
        providerReference: `${label}-GW-PAID`,
      })
      .returning(),
  );
  await tx
    .update(s.providerEvent)
    .set({ outcome: 'posted', processedAt: at('2025-01-15'), attemptId: first.attemptId })
    .where(eq(s.providerEvent.id, notice.id));
  await pay(
    'CLEAR',
    { channel: 'bank_transfer', amountMinor: 400_000n, bankEntryId: entries.CLEAR },
    [[part, 400_000n]],
  );

  /** Instalments for the whole balance, agreed by the President. */
  const arrange = async (invoiceId: string, parts: bigint[]) => {
    const agreed = await approve(tx, 'instalment_plan', staff.finance_director, [
      [staff.president, 'president'],
    ]);
    const plan = one(
      await tx
        .insert(s.instalmentPlan)
        .values({
          invoiceId,
          totalMinor: parts.reduce((sum, amount) => sum + amount, 0n),
          currency,
          reason: `${label} instalments`,
          approvalRequestId: agreed.id,
        })
        .returning(),
    );
    await tx.insert(s.instalment).values(
      parts.map((amountMinor, index) => ({
        planId: plan.id,
        position: index + 1,
        amountMinor,
        dueOn: `2025-0${index + 2}-01`,
      })),
    );
    await agreed.decide();
    await tx
      .update(s.instalmentPlan)
      .set({ approvedAt: new Date() })
      .where(eq(s.instalmentPlan.id, plan.id));
  };

  // One transfer for two people, approved by two others. A second match still waits for one approval.
  const evidenceFor = async (name: string, amountMinor: bigint) => {
    const [file] = await tx
      .insert(s.storedFile)
      .values({
        kind: 'finance_evidence',
        storageKey: `sample/transfer-${name}`,
        originalName: 'transfer-slip.pdf',
        contentType: 'application/pdf',
        byteSize: 1,
        sha256: sha256(`transfer ${name}`),
        uploadedBy: staff.finance_support,
        scanStatus: 'clean',
        checkedAt: at('2025-01-16'),
        releasedType: 'application/pdf',
        releasedSize: 1,
        releasedSha256: sha256(`transfer ${name}`),
      })
      .returning();
    return one(
      await tx
        .insert(s.transferEvidence)
        .values({
          reference: `${label}-EVD-${name}`,
          kind: 'transfer_slip',
          fileId: file!.id,
          payerName: organisation.name,
          amountMinor,
          currency,
          paidOn: '2025-01-15',
          addedBy: staff.finance_support,
        })
        .returning(),
    ).id;
  };
  const propose = async (
    name: string,
    approvers: [string, Role][],
    lines: [string, bigint][],
    creditMinor: bigint,
  ) => {
    const request = await approve(tx, 'payment_match', staff.finance_support, approvers, 2);
    const match = one(
      await tx
        .insert(s.paymentMatch)
        .values({
          bankEntryId: entries[name]!,
          currency,
          approvalRequestId: request.id,
          payerKind: 'organisation',
          payerName: organisation.name,
          creditMinor,
          evidence: `${label} evidence`,
        })
        .returning(),
    );
    const total = lines.reduce((sum, [, amountMinor]) => sum + amountMinor, creditMinor);
    await tx
      .insert(s.paymentMatchEvidence)
      .values({ matchId: match.id, evidenceId: await evidenceFor(name, total) });
    await tx.insert(s.paymentMatchLine).values(
      lines.map(([invoiceId, amountMinor]) => ({
        matchId: match.id,
        invoiceId,
        amountMinor,
        currency,
      })),
    );
    await request.decide();
    return match.id;
  };
  const shares: [string, bigint][] = [
    [sponsored, fee],
    [part, 100_000n],
  ];
  // The transfer pays a part of one invoice, so that part was agreed first.
  await arrange(part, [100_000n, 500_000n]);
  const matchId = await propose('UNCLEAR', board, shares, 900_000n);
  await pay(
    'UNCLEAR',
    {
      channel: 'bank_transfer',
      amountMinor: 2n * fee,
      bankEntryId: entries.UNCLEAR,
      matchId,
      payerId: organisation.id,
    },
    shares,
  );
  // The company paid the whole renewal, so the lapsed member is active again.
  const renewedTerm = one(
    await tx
      .insert(s.membershipTerm)
      .values({
        memberId: members.chidi,
        tierCode: rule.tierCode!,
        startsOn: '2025-01-01',
        endsOn: '2025-12-31',
      })
      .returning(),
  );
  await tx.insert(s.membershipRenewal).values({
    memberId: members.chidi,
    invoiceId: sponsored,
    termId: renewedTerm.id,
    fromStatus: 'lapsed',
    settledMinor: fee,
    exemptedMinor: 0n,
    currency,
  });
  await tx.insert(s.chapterStatusChange).values({
    memberId: members.chidi,
    fromStatus: 'lapsed',
    toStatus: 'active',
    reason: `${label} renewal`,
    changedAt: new Date(),
  });
  await propose('WAITING', board.slice(0, 1), [[part, 500_000n]], 500_000n);
  await tx.insert(s.transferAssignment).values({
    bankEntryId: entries.WAITING!,
    assignedTo: staff.finance_support,
    assignedBy: staff.finance_director,
    reason: `${label} assignment`,
  });
  await tx.insert(s.bankEntryMark).values({
    bankEntryId: entries.PAYOUT!,
    reason: `${label} payout`,
    markedBy: staff.finance_director,
  });

  const adjust = async (name: string, values: Partial<typeof s.adjustment.$inferInsert>) => {
    const request = await approve(tx, 'adjustment', staff.finance_director, [
      [staff.president, 'president'],
    ]);
    const { id } = one(
      await tx
        .insert(s.adjustment)
        .values({
          reference: `${label}-ADJ-${name}`,
          kind: 'refund',
          amountMinor: fee,
          currency,
          reason: `${label} adjustment`,
          evidence: `${label} evidence`,
          approvalRequestId: request.id,
          ...values,
        })
        .returning(),
    );
    await request.decide();
    await tx
      .update(s.adjustment)
      .set({
        postedAt: new Date(),
        postedBy: staff.finance_director,
        ...(values.paymentId && {
          externalReference: `${label}-RETURNED-${name}`,
          executedOn: '2025-01-20',
          executedNote: `${label} evidence`,
        }),
      })
      .where(eq(s.adjustment.id, id));
    return id;
  };
  await adjust('EXEMPT', { kind: 'exemption', invoiceId: exempt });
  await tx.insert(s.allocation).values({
    paymentId: returned.id,
    invoiceId: refunded,
    amountMinor: -fee,
    currency,
    reversalOfId: returned.allocations[0],
    adjustmentId: await adjust('REFUND', { paymentId: returned.id }),
  });

  // A part of joining dues went back: the balance is open again, and Membership has to look.
  const partBack = await adjust('PART-BACK', { paymentId: joining.id, amountMinor: 200_000n });
  const back = { paymentId: joining.id, invoiceId: joined, currency };
  await tx.insert(s.allocation).values([
    {
      ...back,
      amountMinor: -fee,
      reversalOfId: joining.allocations[0],
      adjustmentId: partBack,
    },
    { ...back, amountMinor: fee - 200_000n },
  ]);
  await tx
    .insert(s.membershipReview)
    .values({ memberId: members.hauwa, invoiceId: joined, adjustmentId: partBack });

  // The provider reported another amount than the invoice, and two people closed the question.
  const presidentApproves: [string, Role][] = [[staff.president, 'president']];
  const closing = await approve(tx, 'finance_exception', staff.finance_director, presidentApproves);
  const closure = one(
    await tx
      .insert(s.exceptionClosure)
      .values({
        attemptId: await attemptOnline(`${label}-GW-WRONG`, due, 'mismatched', at('2025-01-14')),
        finding: 'returned',
        evidence: `${label} evidence`,
        externalReference: `${label}-RETURNED-WRONG`,
        approvalRequestId: closing.id,
      })
      .returning(),
  );
  await closing.decide();
  await tx
    .update(s.exceptionClosure)
    .set({ closedAt: new Date() })
    .where(eq(s.exceptionClosure.id, closure.id));

  await arrange(due, [600_000n, 400_000n]);

  const amounts = { currency, grossMinor: 2n * fee, deductionMinor: 20_000n, netMinor: 1_980_000n };
  const payout = { provider: 'sample_gateway', settledOn: '2025-01-16', ...amounts };
  const [settled, notInBank] = await tx
    .insert(s.settlement)
    .values([
      {
        ...payout,
        providerReference: `${label}-SETTLED`,
        bankEntryId: entries.PAYOUT,
        reconciledAt: at('2025-01-17'),
        reconciledBy: staff.finance_director,
      },
      { ...payout, providerReference: `${label}-NOT-IN-BANK` },
    ])
    .returning();
  await tx.insert(s.settlementLine).values(
    [first.id, second.id].map((paymentId, index) => ({
      settlementId: settled!.id,
      providerReference: `${label}-LINE-${index + 1}`,
      paymentId,
      currency,
      grossMinor: fee,
      deductionMinor: 10_000n,
      netMinor: fee - 10_000n,
    })),
  );
  // The second payout is not in the bank. Finance explained it, and the President agreed.
  const agreeing = await approve(
    tx,
    'finance_difference',
    staff.finance_director,
    presidentApproves,
  );
  const explanation = one(
    await tx
      .insert(s.differenceExplanation)
      .values({
        kind: 'payout_missing',
        settlementId: notInBank!.id,
        evidence: `${label} evidence`,
        approvalRequestId: agreeing.id,
      })
      .returning(),
  );
  await agreeing.decide();
  await tx
    .update(s.differenceExplanation)
    .set({ agreedAt: new Date() })
    .where(eq(s.differenceExplanation.id, explanation.id));
  await tx.insert(s.statementLayout).values({
    accountLabel: `${label} account`,
    dateColumn: 'Value date',
    descriptionColumn: 'Details',
    moneyInColumn: 'Credit',
    moneyOutColumn: 'Debit',
    createdBy: staff.finance_director,
  });
}

async function sampleEvents(tx: Transaction, staff: Staff, members: Members) {
  const draft = async (title: string, more: Partial<typeof s.event.$inferInsert> = {}) =>
    one(
      await tx
        .insert(s.event)
        .values({
          title: `${label} ${title}`,
          startsAt: at('2025-05-10'),
          endsAt: new Date('2025-05-10T10:00:00Z'),
          timeZone: 'Africa/Lagos',
          visibility: 'members',
          capacity: 100,
          attendanceMinimumMinutes: 45, // An invented rule. The real one is undecided (D11).
          createdBy: staff.education_team,
          ...more,
        })
        .returning(),
    ).id;
  const update = (id: string, values: Partial<typeof s.event.$inferInsert>) =>
    tx.update(s.event).set(values).where(eq(s.event.id, id));
  const publish = async (id: string) => {
    const request = await approve(tx, 'event_publication', staff.education_team, [
      [staff.education_director, 'education_director'],
    ]);
    await update(id, { approvalRequestId: request.id });
    await request.decide();
    await update(id, { status: 'published', publishedAt: new Date() });
    return id;
  };

  // The first version is approved. The second one waits.
  const askRule = async (version: number, minimumMinutes: number) => {
    const request = await approve(tx, 'attendance_rule', staff.education_director, [
      [staff.membership_director, 'membership_director'],
    ]);
    const { id } = one(
      await tx
        .insert(s.attendanceRule)
        .values({
          name: `${label} rule, invented`,
          version,
          minimumMinutes,
          approvalRequestId: request.id,
          createdBy: staff.education_director,
        })
        .returning(),
    );
    return { id, decide: request.decide };
  };
  const rule = await askRule(1, 45);
  await rule.decide();
  await askRule(2, 60);
  // Rules still empty, as before anyone has decided them.
  await draft('draft event', { visibility: null, attendanceMinimumMinutes: null });
  const cancelled = await publish(await draft('cancelled event'));
  await update(cancelled, {
    status: 'cancelled',
    cancelledAt: new Date(),
    cancelReason: `${label} cancellation`,
  });
  const full = await publish(await draft('full event', { capacity: 1 }));
  await tx
    .insert(s.registration)
    .values({ eventId: full, fullName: 'Ada Example', email: 'ada@example.test' });

  const eventId = await publish(await draft('finished event', { attendanceRuleId: rule.id }));
  const register = async (name: string, memberId?: string) =>
    one(
      await tx
        .insert(s.registration)
        .values({
          eventId,
          memberId,
          fullName: `${name} Example`,
          email: `${name.toLowerCase()}@example.test`,
        })
        .returning(),
    ).id;
  // A public event a year from now: a guest with a place, one who never confirmed, and a new time that waits.
  const nextYear = new Date().getUTCFullYear() + 1;
  const hours = (from: string, to: string) => ({
    startsAt: new Date(`${nextYear}-11-04T${from}:00Z`),
    endsAt: new Date(`${nextYear}-11-04T${to}:00Z`),
  });
  const details = {
    ...hours('17:00', '18:00'),
    description: `${label} description of an invented event.`,
    hostName: 'Host Example',
    capacity: 20,
  };
  const open = await publish(
    await draft('open event', {
      ...details,
      visibility: 'public',
      guestsAllowed: true,
      attendanceMinimumMinutes: null, // Not chosen yet.
    }),
  );
  await tx.insert(s.eventJoining).values({
    eventId: open,
    link: 'https://meeting.example.test/j/sample',
    updatedBy: staff.education_team,
  });
  // The portal should make its Zoom session, but the first tries failed. "Try again" works with the practice Zoom.
  await tx
    .insert(s.eventSession)
    .values({ eventId: open, kind: 'webinar', managed: true, updatedBy: staff.education_team });
  await tx
    .insert(s.zoomSync)
    .values({ eventId: open, status: 'failed', attempts: 3, lastError: 'unavailable' });
  const askPlace = async (name: string, confirmedAt?: Date) =>
    one(
      await tx
        .insert(s.eventGuest)
        .values({
          eventId: open,
          fullName: `${name} Example`,
          email: `${name.toLowerCase()}@example.test`,
          confirmedAt,
        })
        .returning(),
    );
  await askPlace('Undecided');
  const visitor = await askPlace('Visitor', new Date());
  await tx.insert(s.registration).values({
    eventId: open,
    guestId: visitor.id,
    fullName: visitor.fullName,
    email: visitor.email,
  });
  const { id: changeRequest } = await approve(tx, 'event_change', staff.education_team, []);
  await tx.insert(s.eventChange).values({
    eventId: open,
    ...details,
    ...hours('18:00', '19:00'),
    approvalRequestId: changeRequest,
  });

  const ada = await register('Ada', members.ada);
  const bayo = await register('Bayo', members.bayo);
  const guest = await register('Guest');
  const { id: importId } = one(
    await tx
      .insert(s.attendanceImport)
      .values({
        eventId,
        source: 'csv',
        contentSha256: sha256('sample attendance'),
        importedBy: staff.education_team,
        headingRow: 1,
        nameColumn: 'Name',
        emailColumn: 'Email',
        joinedColumn: 'Join time',
        leftColumn: 'Leave time',
        dayOrder: 'year',
        timeZone: 'UTC',
        leftOut: 1,
        leftOutReason: `${label} reason: a row without times`,
      })
      .returning(),
  );
  // Ada joins twice with an overlap, Bayo leaves early, the guest was cut off and one join was nobody's.
  const joins: [string | null, string, string][] = [
    [ada, '09:00', '09:30'],
    [ada, '09:25', '10:00'],
    [bayo, '09:00', '09:20'],
    [guest, '09:00', '09:40'],
    [null, '09:05', '09:50'],
  ];
  const entries = await tx
    .insert(s.attendanceEntry)
    .values(
      joins.map(([registrationId, from, to], index) => ({
        importId,
        eventId,
        rowNumber: index + 1,
        reportedName: registrationId ? null : 'Unknown Example',
        joinedAt: new Date(`2025-05-10T${from}:00Z`),
        leftAt: new Date(`2025-05-10T${to}:00Z`),
      })),
    )
    .returning({ id: s.attendanceEntry.id });
  await tx.insert(s.attendanceReview).values(
    entries.map(({ id }, index) => {
      const registrationId = joins[index]![0];
      return {
        entryId: id,
        eventId,
        outcome: registrationId ? ('matched' as const) : ('not_registered' as const),
        registrationId,
        basis: 'person' as const,
        reason: `${label} answer`,
        decidedBy: staff.education_team,
      };
    }),
  );
  await tx.insert(s.eligibilityException).values({
    registrationId: guest,
    eventId,
    importId,
    reason: `${label} reason: cut off`,
    askedBy: staff.education_team,
  });
  const decide = async (
    batchId: string,
    registrationId: string,
    minutesAttended: number,
    outcome: 'eligible' | 'not_eligible' | 'exception',
  ) => ({
    registrationId,
    decisionId: one(
      await tx
        .insert(s.eligibilityDecision)
        .values({
          registrationId,
          batchId,
          secondsAttended: minutesAttended * 60,
          minutesAttended,
          minimumMinutes: 45,
          outcome,
          reason: `${label} reason`,
          decidedBy: staff.education_team,
        })
        .returning(),
    ).id,
  });

  const designed = await approve(tx, 'certificate_template', staff.education_team, [
    [staff.membership_director, 'membership_director'],
  ]);
  const design = one(
    await tx
      .insert(s.certificateTemplate)
      .values({
        name: `${label} design`,
        version: 1,
        title: `${label} certificate`,
        lead: 'This invented certificate names',
        statement: 'for the invented event',
        signatoryName: 'Bola Example',
        signatoryRole: 'Education Director',
        showMinutes: false,
        approvalRequestId: designed.id,
        createdBy: staff.education_team,
      })
      .returning(),
  );
  await designed.decide();
  const held = one(await tx.select().from(s.event).where(eq(s.event.id, eventId)));

  type Listed = { registrationId: string; decisionId: string };
  const release = async (judge: (batchId: string) => Promise<Listed[]>) => {
    const request = await approve(tx, 'certificate_release', staff.education_team, [
      [staff.membership_director, 'membership_director'],
    ]);
    const batch = one(
      await tx
        .insert(s.certificateBatch)
        .values({
          eventId,
          importId,
          ruleId: rule.id,
          templateId: design.id,
          approvalRequestId: request.id,
        })
        .returning(),
    );
    const people = await judge(batch.id);
    const items = await tx
      .insert(s.certificateBatchItem)
      .values(people.map((person) => ({ batchId: batch.id, ...person })))
      .returning();
    await request.decide();
    return items;
  };
  const certify = async (
    number: number,
    item: typeof s.certificateBatchItem.$inferSelect,
    recipientName: string,
    replacesCertificateId?: string,
  ) =>
    one(
      await tx
        .insert(s.certificate)
        .values({
          number: `${label}-CERT-${number}`,
          registrationId: item.registrationId,
          batchItemId: item.id,
          recipientName,
          templateId: design.id,
          eventTitle: held.title,
          startsAt: held.startsAt,
          endsAt: held.endsAt,
          issuedAt: new Date('2025-05-12T09:00:00Z'),
          replacesCertificateId,
        })
        .returning(),
    ).id;
  const items = await release(async (batchId) => {
    await decide(batchId, bayo, 20, 'not_eligible');
    return [
      await decide(batchId, ada, 60, 'eligible'),
      await decide(batchId, guest, 40, 'exception'),
    ];
  });
  await certify(1, items[0]!, 'Ada Example');
  const misspelt = await certify(2, items[1]!, 'Guest Example');
  const change = await approve(tx, 'certificate_change', staff.education_team, [
    [staff.membership_director, 'membership_director'],
  ]);
  await tx.insert(s.certificateChange).values({
    certificateId: misspelt,
    kind: 'correct',
    recipientName: 'Guest T. Example',
    templateId: design.id,
    approvalRequestId: change.id,
    createdBy: staff.education_team,
  });
  await change.decide();
  await tx
    .update(s.certificate)
    .set({
      revokedAt: new Date(),
      revokedBy: staff.membership_director,
      revokeReason: `${label} typo`,
    })
    .where(eq(s.certificate.id, misspelt));
  await certify(3, items[1]!, 'Guest T. Example', misspelt);
}

/** Three meetings: one for the officers, one that the Board can read, and one that was closed to it again. */
async function sampleGovernance(tx: Transaction, staff: Staff) {
  const paper = async (name: string) => {
    const id = await sampleFile(tx, `${name}.pdf`, staff.secretary, 'minutes');
    await tx
      .update(s.storedFile)
      .set({
        scanStatus: 'clean',
        checkedAt: new Date(),
        releasedType: 'application/pdf',
        releasedSize: 1,
        releasedSha256: sha256(name),
      })
      .where(eq(s.storedFile.id, id));
    return id;
  };
  const meeting = async (number: number) => {
    const words = { meetingTitle: `${label} meeting ${number}`, meetingOn: `2025-02-0${number}` };
    const { id } = one(
      await tx
        .insert(s.minutes)
        .values({ ...words, reference: `${label}-MIN-${number}`, createdBy: staff.secretary })
        .returning(),
    );
    return async (version: number, audience: 'officers' | 'board', approved: boolean) => {
      const saved = one(
        await tx
          .insert(s.minutesVersion)
          .values({
            ...words,
            minutesId: id,
            version,
            audience,
            ownerId: staff.secretary,
            fileId: await paper(`minutes-${number}-${version}`),
            changeNote: version > 1 ? `${label} correction` : null,
            draftedBy: staff.secretary,
          })
          .returning(),
      ).id;
      await tx.insert(s.minutesAttachment).values({
        minutesVersionId: saved,
        fileId: await paper(`paper-${number}-${version}`),
        label: `${label} private paper`,
        isPrivate: true,
      });
      if (!approved) return saved;
      const request = await approve(tx, 'minutes', staff.secretary, [
        [staff.president, 'president'],
      ]);
      const thisVersion = eq(s.minutesVersion.id, saved);
      await tx.update(s.minutesVersion).set({ approvalRequestId: request.id }).where(thisVersion);
      await request.decide();
      await tx.update(s.minutesVersion).set({ approvedAt: new Date() }).where(thisVersion);
      return saved;
    };
  };
  const first = await meeting(1);
  const approved = await first(1, 'officers', true);
  await first(2, 'officers', false);
  const shared = await (await meeting(2))(1, 'board', true);
  const closed = await (await meeting(3))(1, 'board', true);
  await tx.insert(s.minutesClosure).values({
    minutesVersionId: closed,
    reason: `${label} closing`,
    closedBy: staff.president,
  });

  const decision = {
    reference: `${label}-DEC-1`,
    summary: `${label} decision`,
    decidedOn: '2025-02-01',
    ownerId: staff.it_admin,
    minutesVersionId: approved,
    recordedBy: staff.secretary,
  };
  const before = one(await tx.insert(s.decision).values(decision).returning());
  const now = one(
    await tx
      .insert(s.decision)
      .values({
        ...decision,
        version: 2,
        status: 'done',
        supersedesId: before.id,
        changeNote: `${label} change`,
      })
      .returning(),
  );
  await tx.insert(s.decision).values({
    ...decision,
    reference: `${label}-DEC-2`,
    summary: `${label} decision for the Board`,
    decidedOn: '2025-02-02',
    minutesVersionId: shared,
  });
  const [change] = await tx
    .select({ id: s.applicationChange.id })
    .from(s.applicationChange)
    .where(eq(s.applicationChange.toStatus, 'approved'))
    .limit(1);
  await tx.insert(s.decisionLink).values({
    decisionId: now.id,
    applicationChangeId: change!.id,
    note: `${label} note for Membership`,
    linkedBy: staff.secretary,
  });
}

/** One notice that went to the sample member, one that waits, and two resources. */
async function sampleNotices(tx: Transaction, staff: Staff) {
  const words = {
    body: `${label} words that nobody in ICF Nigeria wrote or approved.`,
    audience: ['active' as const],
    draftedBy: staff.membership_support,
    editors: [staff.membership_support],
  };
  const make = async (title: string, approvers: [string, Role][]) => {
    const { id } = one(
      await tx
        .insert(s.memberNotice)
        .values({ ...words, title, body: `${words.body} (${title})` })
        .returning(),
    );
    const request = await approve(tx, 'member_notice', staff.membership_support, approvers);
    await tx
      .update(s.memberNotice)
      .set({ status: 'waiting', approvalRequestId: request.id, expectedCount: 1 })
      .where(eq(s.memberNotice.id, id));
    await request.decide();
    return id;
  };
  await make(`${label} notice that waits`, []);
  const sent = await make(`${label} notice`, [[staff.secretary, 'secretary']]);
  await tx.update(s.memberNotice).set({ status: 'scheduled' }).where(eq(s.memberNotice.id, sent));
  await tx
    .update(s.memberNotice)
    .set({ status: 'sent', settledAt: new Date(), sentCount: 1, leftOutCount: 0 })
    .where(eq(s.memberNotice.id, sent));
  await tx.insert(s.notification).values({
    dedupeKey: `notice.published:${staff.member}:${sent}`,
    kind: 'notice.published',
    recipientUserId: staff.member,
    targetType: 'member_notice',
    targetId: sent,
    inPortal: true,
    status: 'sent',
    settledAt: new Date(),
  });

  for (const [title, approvers] of [
    [`${label} resource`, [[staff.membership_director, 'membership_director']]],
    [`${label} resource that waits`, []],
  ] as [string, [string, Role][]][]) {
    const request = await approve(tx, 'member_resource', staff.membership_support, approvers);
    const { id } = one(
      await tx
        .insert(s.memberResource)
        .values({
          title,
          description: `${label} page that does not exist.`,
          url: 'https://resources.example.test/page',
          addedBy: staff.membership_support,
          addedAs: 'membership_support',
          approvalRequestId: request.id,
        })
        .returning(),
    );
    await request.decide();
    if (approvers.length)
      await tx
        .update(s.memberResource)
        .set({ publishedAt: new Date() })
        .where(eq(s.memberResource.id, id));
  }
}

async function sampleAccess(tx: Transaction, staff: Staff, members: Members) {
  const request = await approve(tx, 'access_change', staff.secretary, [], 1);
  await tx.insert(s.accessRequest).values({
    action: 'grant_role',
    approvalRequestId: request.id,
    requestedAs: 'secretary',
    targetName: 'New Example',
    targetEmail: 'new-officer@example.test',
    role: 'education_team',
  });
  // Both wait for somebody else's decision (D15).
  const [leaving] = await tx
    .select()
    .from(s.roleAssignment)
    .where(
      and(
        eq(s.roleAssignment.userId, staff.board_member),
        eq(s.roleAssignment.role, 'board_member'),
      ),
    );
  const handover = await approve(tx, 'role_handover', staff.secretary, [], 1);
  await tx.insert(s.roleHandover).values({
    kind: 'handover',
    approvalRequestId: handover.id,
    requestedAs: 'secretary',
    role: 'board_member',
    outgoingUserId: staff.board_member,
    outgoingAssignmentId: leaving!.id,
    incomingName: 'Incoming Example',
    incomingEmail: 'incoming-board@example.test',
    evidence: `${label} minute 12`,
  });
  const support = await approve(tx, 'support_access', staff.it_admin, [], 1);
  await tx.insert(s.supportAccess).values({
    approvalRequestId: support.id,
    requestedBy: staff.it_admin,
    memberId: members.ada,
    minutes: 30,
  });
  // Ended, and without effect in any case: ICF Nigeria has not decided on delegation (D15).
  await tx.insert(s.delegation).values({
    fromUserId: staff.education_director,
    toUserId: staff.education_team,
    permission: 'education_workspace:view',
    startsAt: at('2025-01-01'),
    endsAt: at('2025-02-01'),
    reason: `${label} delegation`,
    approvedBy: staff.president,
  });
}
