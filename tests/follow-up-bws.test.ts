import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import {
  parseBwsInput,
  parseFollowUpCompletionInput,
  weeklyBwsTotals,
} from "../lib/follow-up-bws";
import { parseFollowUpInput, type FollowUpTask } from "../lib/follow-ups";

const appointment = {
  title: "Follow-up",
  customer_name: "Kundin",
  offer_subject: "Rechtsschutz",
  start_time: "2026-11-04T08:00:00Z",
  end_time: "2026-11-04T08:30:00Z",
};
function task(
  id: string,
  offer_bws: number | null,
  status: FollowUpTask["status"] = "pending",
  realized_bws: number | null = null,
  start_time = appointment.start_time,
): FollowUpTask {
  return {
    ...appointment,
    id,
    owner_id: "owner",
    assigned_to: "owner",
    customer_email: null,
    customer_phone: null,
    notes: "",
    created_at: "",
    updated_at: "",
    start_time,
    status,
    offer_bws,
    realized_bws,
  };
}

test("BWS accepts empty optional values, German amounts, zero and bounded cents", () => {
  for (const empty of [null, "", "  "])
    assert.equal(parseBwsInput(empty), null);
  for (const [input, expected] of [
    ["350,00", 350],
    ["1.250,50", 1250.5],
    ["0", 0],
    [0, 0],
    [1250.5, 1250.5],
    ["999.999.999,00", 999999999],
    ["42,1", 42.1],
  ] as const)
    assert.equal(parseBwsInput(input), expected, String(input));
  for (const invalid of [
    -1,
    "-1",
    NaN,
    Infinity,
    "NaN",
    "1e3",
    "1E+3",
    "1,234",
    "1.25,00",
    "12.34,50",
    "1,2,3",
    1.001,
    1000000000,
    {},
    [],
    true,
  ])
    assert.equal(parseBwsInput(invalid), undefined, String(invalid));
});

test("completion and reopening require explicit amounts and reject unrelated fields", () => {
  for (const realized_bws of [0, 1200, 1500, 123.45])
    assert.deepEqual(
      parseFollowUpCompletionInput({ status: "completed", realized_bws }),
      { status: "completed", realized_bws },
    );
  assert.deepEqual(
    parseFollowUpCompletionInput({ status: "pending", realized_bws: null }),
    { status: "pending", realized_bws: null },
  );
  for (const invalid of [
    { status: "completed" },
    { status: "completed", realized_bws: null },
    { status: "completed", realized_bws: -1 },
    { status: "completed", realized_bws: "1200" },
    { status: "completed", realized_bws: 0.001 },
    { status: "completed", realized_bws: NaN },
    { status: "completed", realized_bws: 1000000000 },
    { status: "pending", realized_bws: 0 },
    { status: "rescheduled", realized_bws: null },
    { status: "completed", realized_bws: 1500, offer_bws: 5000 },
    {},
    null,
    [],
  ])
    assert.equal(
      parseFollowUpCompletionInput(invalid),
      null,
      JSON.stringify(invalid),
    );
});

test("server appointment validation keeps optional legacy BWS and rejects invalid values", () => {
  assert.ok(parseFollowUpInput(appointment));
  assert.equal(
    parseFollowUpInput({ ...appointment, offer_bws: 0 })?.offer_bws,
    0,
  );
  assert.equal(
    parseFollowUpInput({ ...appointment, offer_bws: null })?.offer_bws,
    null,
  );
  assert.equal(
    parseFollowUpInput({ ...appointment, offer_bws: 1250.5 })?.offer_bws,
    1250.5,
  );
  assert.equal(
    parseFollowUpInput({ ...appointment, offer_bws: "1.250,50" })?.offer_bws,
    1250.5,
  );
  for (const value of [-1, 0.001, "1,234", NaN, Infinity, 1000000000])
    assert.equal(
      parseFollowUpInput({ ...appointment, offer_bws: value }),
      null,
    );
});

test("closing 1500 from 5000 potential realizes the entered amount without counting the offer twice", () => {
  const open = [task("target", 1500), task("other", 3500, "rescheduled")];
  assert.deepEqual(weeklyBwsTotals(open, "2026-11-02"), {
    possible: 5000,
    realized: 0,
  });
  for (const amount of [1500, 1200, 0]) {
    const closed = [
      { ...open[0], status: "completed" as const, realized_bws: amount },
      open[1],
    ];
    assert.deepEqual(weeklyBwsTotals(closed, "2026-11-02"), {
      possible: 3500,
      realized: amount,
    });
    // Replacing an already completed record edits its value; there is no ledger append.
    closed[0] = { ...closed[0], realized_bws: amount };
    assert.deepEqual(weeklyBwsTotals(closed, "2026-11-02"), {
      possible: 3500,
      realized: amount,
    });
    assert.equal(closed[0].offer_bws, 1500);
    assert.deepEqual(
      weeklyBwsTotals(
        [{ ...closed[0], status: "pending", realized_bws: null }, closed[1]],
        "2026-11-02",
      ),
      { possible: 5000, realized: 0 },
    );
  }
});

test("offer edits, realized edits, deletion and moving weeks recalculate from appointment state", () => {
  const tasks = [task("open", 3500), task("closed", 1500, "completed", 1200)];
  assert.deepEqual(
    weeklyBwsTotals(
      [
        { ...tasks[0], offer_bws: 4000 },
        { ...tasks[1], realized_bws: 900 },
      ],
      "2026-11-02",
    ),
    { possible: 4000, realized: 900 },
  );
  assert.deepEqual(weeklyBwsTotals(tasks.slice(1), "2026-11-02"), {
    possible: 0,
    realized: 1200,
  });
  const moved = [{ ...tasks[0], start_time: "2026-11-09T08:00:00Z" }, tasks[1]];
  assert.deepEqual(weeklyBwsTotals(moved, "2026-11-02"), {
    possible: 0,
    realized: 1200,
  });
  assert.deepEqual(weeklyBwsTotals(moved, "2026-11-09"), {
    possible: 3500,
    realized: 0,
  });
  assert.deepEqual(
    weeklyBwsTotals(
      [task("legacy", null), task("legacy-closed", null, "completed")],
      "2026-11-02",
    ),
    { possible: 0, realized: 0 },
  );
});

test("Berlin Monday–Sunday boundaries cross ISO years and both DST transitions by appointment start", () => {
  for (const [monday, before, first, last, after] of [
    [
      "2026-12-28",
      "2026-12-27T22:59:59Z",
      "2026-12-27T23:00:00Z",
      "2027-01-03T22:59:59Z",
      "2027-01-03T23:00:00Z",
    ],
    [
      "2026-03-23",
      "2026-03-22T22:59:59Z",
      "2026-03-22T23:00:00Z",
      "2026-03-29T21:59:59Z",
      "2026-03-29T22:00:00Z",
    ],
    [
      "2026-10-19",
      "2026-10-18T21:59:59Z",
      "2026-10-18T22:00:00Z",
      "2026-10-25T22:59:59Z",
      "2026-10-25T23:00:00Z",
    ],
  ]) {
    const tasks = [
      task("before", 100, "pending", null, before),
      task("first", 10, "rescheduled", null, first),
      task("last", 30, "completed", 20, last),
      task("after", 100, "completed", 100, after),
    ];
    assert.deepEqual(
      weeklyBwsTotals(tasks, monday),
      { possible: 10, realized: 20 },
      monday,
    );
  }
});

test("BWS migration preserves legacy data, participant policies, grants and sales entries", async () => {
  const db = new PGlite();
  const creator = "00000000-0000-4000-8000-000000000001";
  const assignee = "00000000-0000-4000-8000-000000000002";
  const outsider = "00000000-0000-4000-8000-000000000003";
  const migrate = async (file: string) =>
    db.exec(
      await readFile(
        new URL(`../supabase/migrations/${file}`, import.meta.url),
        "utf8",
      ),
    );
  const policies = () =>
    db.query(
      "select policyname,qual,with_check from pg_policies where tablename='follow_up_tasks' order by policyname",
    );
  const grants = () =>
    db.query(
      "select grantee,privilege_type from information_schema.role_table_grants where table_name='follow_up_tasks' order by grantee,privilege_type",
    );
  const asUser = async <T>(id: string, action: () => Promise<T>) => {
    await db.exec("begin; set local role authenticated");
    await db.query("select set_config('request.jwt.claim.sub',$1,true)", [id]);
    try {
      const result = await action();
      await db.exec("commit");
      return result;
    } catch (error) {
      await db.exec("rollback");
      throw error;
    }
  };
  try {
    await db.exec(`create role anon; create role authenticated; create role service_role;
      create schema auth; create schema storage;
      create table auth.users(id uuid primary key,email text,raw_user_meta_data jsonb default '{}');
      create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
      create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
      create table storage.objects(id uuid primary key default gen_random_uuid(),bucket_id text,name text);
      create function storage.foldername(path text) returns text[] language sql immutable as $$ select string_to_array(path,'/') $$;
      alter table storage.objects enable row level security;
      grant usage on schema public,auth,storage to authenticated,anon;
      grant execute on function auth.uid() to authenticated,anon;
      grant select on storage.objects to authenticated;`);
    for (const file of [
      "202609280001_goal_track.sql",
      "202610220001_offers.sql",
      "202610230001_offer_deliveries.sql",
      "202610260001_followups_learning.sql",
      "202610260002_standalone_follow_ups.sql",
      "202610120001_team_calendar.sql",
      "202610140001_calendar_roster.sql",
      "202610210001_calendar_partner_permissions.sql",
      "202610280001_follow_up_delegation.sql",
      "202611110001_follow_up_appointment_types.sql",
      "202611130001_follow_up_outcome.sql",
    ])
      await migrate(file);
    await db.query(
      "insert into auth.users(id,email) values ($1,'creator@test.invalid'),($2,'assignee@test.invalid'),($3,'outsider@test.invalid')",
      [creator, assignee, outsider],
    );
    await db.exec("update public.profiles set active=true");
    await db.query(
      "update public.profiles set can_manage_team_calendar=true where id=$1",
      [creator],
    );
    const inserted = await asUser(creator, () =>
      db.query<{ id: string }>(
        "insert into public.follow_up_tasks(owner_id,assigned_to,title,customer_name,offer_subject,start_time,end_time,status) values ($1,$2,'Legacy','Kundin','Angebot','2026-11-04T08:00:00Z','2026-11-04T08:30:00Z','completed') returning id",
        [creator, assignee],
      ),
    );
    const id = inserted.rows[0].id;
    const before = await db.query(
      "select * from public.follow_up_tasks order by id",
    );
    const policiesBefore = await policies();
    const grantsBefore = await grants();
    const salesBefore = await db.query(
      "select * from public.sales_entries order by id",
    );
    // Apply the CLI-generated BWS migration after preserving legacy snapshots.
    await migrate("20261202150441_follow_up_bws.sql");
    const after = await db.query<Record<string, unknown>>(
      "select * from public.follow_up_tasks order by id",
    );
    assert.deepEqual(
      after.rows.map(({ offer_bws, realized_bws, ...legacy }) => {
        assert.equal(offer_bws, null);
        assert.equal(realized_bws, null);
        return legacy;
      }),
      before.rows,
    );
    assert.deepEqual((await policies()).rows, policiesBefore.rows);
    assert.deepEqual((await grants()).rows, grantsBefore.rows);
    for (const user of [creator, assignee]) {
      assert.equal(
        (
          await asUser(user, () =>
            db.query("select id from public.follow_up_tasks where id=$1", [id]),
          )
        ).rows.length,
        1,
      );
      await asUser(user, () =>
        db.query(
          "update public.follow_up_tasks set status='pending',realized_bws=null where id=$1",
          [id],
        ),
      );
      await asUser(user, () =>
        db.query(
          "update public.follow_up_tasks set offer_bws=1500 where id=$1",
          [id],
        ),
      );
      await asUser(user, () =>
        db.query(
          "update public.follow_up_tasks set status='completed',realized_bws=1200 where id=$1",
          [id],
        ),
      );
      await assert.rejects(
        asUser(user, () =>
          db.query(
            "update public.follow_up_tasks set offer_bws=1700 where id=$1",
            [id],
          ),
        ),
        /original offer BWS/i,
      );
      await assert.rejects(
        asUser(user, () =>
          db.query(
            "update public.follow_up_tasks set status='pending',realized_bws=null,offer_bws=1700 where id=$1",
            [id],
          ),
        ),
        /original offer BWS/i,
      );
      await assert.rejects(
        asUser(user, () =>
          db.query(
            "update public.follow_up_tasks set realized_bws=null where id=$1",
            [id],
          ),
        ),
        /realized/i,
      );
    }
    assert.equal(
      (
        await asUser(outsider, () =>
          db.query("select id from public.follow_up_tasks"),
        )
      ).rows.length,
      0,
    );
    assert.equal(
      (
        await asUser(outsider, () =>
          db.query(
            "update public.follow_up_tasks set realized_bws=999 where id=$1 returning id",
            [id],
          ),
        )
      ).rows.length,
      0,
    );
    assert.equal(
      (
        await asUser(outsider, () =>
          db.query(
            "delete from public.follow_up_tasks where id=$1 returning id",
            [id],
          ),
        )
      ).rows.length,
      0,
    );
    for (const column of ["offer_bws", "realized_bws"]) {
      for (const invalid of [-1, 1000000000])
        await assert.rejects(
          db.query(
            `update public.follow_up_tasks set ${column}=$1 where id=$2`,
            [invalid, id],
          ),
        );
    }
    assert.deepEqual(
      (
        await db.query<{
          offer_bws: string | number;
          realized_bws: string | number;
        }>(
          "select offer_bws,realized_bws from public.follow_up_tasks where id=$1",
          [id],
        )
      ).rows.map((row) => ({
        offer_bws: Number(row.offer_bws),
        realized_bws: Number(row.realized_bws),
      })),
      [{ offer_bws: 1500, realized_bws: 1200 }],
    );
    assert.deepEqual(
      (await db.query("select * from public.sales_entries order by id")).rows,
      salesBefore.rows,
    );
  } finally {
    await db.close();
  }
});
