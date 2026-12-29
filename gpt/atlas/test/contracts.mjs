import { readFileSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import assert from "node:assert/strict";
import { stringify, parse } from "yaml";
import Ajv from "ajv/dist/2020.js";

// A required field list keeps the deliberately open, versioned artifact bodies
// distinct from the stable HTTP envelope.
const str = { type: "string" },
  int = { type: "integer" },
  bool = { type: "boolean" },
  obj = { type: "object" };
const array = (items = obj) => ({ type: "array", items });
const fields = (names, overrides = {}) => {
  const required = names.split(" ").filter(Boolean);
  return {
    type: "object",
    required,
    properties: {
      ...Object.fromEntries(required.map((k) => [k, str])),
      ...overrides,
    },
  };
};
const site = fields("id code kind name", {
  revision: int,
  cartons: { type: ["integer", "null"] },
});
const entry = fields("id kind stream_id revision title body", {
  revision: int,
  body: obj,
});
const portal = { enum: ["Police", "CID", "Defence", "Logistics"] };
const account = fields(
  "user_id workspace role email csrf epoch can_export workspaces",
  {
    epoch: int,
    can_export: bool,
    workspaces: array(fields("id name tenant portal", { portal })),
  },
);
const sources = {
  type: "object",
  properties: { csv: str, file: str, format_name: str, mapping: obj },
  anyOf: [{ required: ["csv"] }, { required: ["file", "format_name"] }],
};
const steps = { type: "array", items: str, minItems: 1, maxItems: 3 };
const count = { type: ["integer", "string"] };
const proposal = fields("type key data_type");
const agencyAlert = fields(
  "id stream_id title revision created_at rules due rank detail task state owner note escalation decision_id",
  {
    revision: int,
    rank: int,
    rules: array(str),
    due: { type: ["string", "null"] },
    task: { type: ["string", "null"] },
    escalation: { type: ["string", "null"] },
    decision_id: { type: ["string", "null"] },
    owner: { type: ["string", "null"] },
  },
);
const handover = fields(
  "id stream_id title revision created_at sender recipient actor state count hours due timing",
  {
    revision: int,
    count: int,
    hours: int,
    due: { type: ["string", "null"] },
    timing: { type: ["string", "null"] },
  },
);
const range = (maximum) => ({ ...int, minimum: 1, maximum });
const settings = "staff hours review handover order";
const config = {
  staff: range(24),
  hours: range(12),
  review: range(120),
  handover: range(120),
  order: { enum: ["priority", "deadline", "oldest"] },
};
const pair = (items) => ({ ...array(items), minItems: 2, maxItems: 2 });
const outcome = fields("finish within missed", {
  finish: int,
  within: bool,
  missed: bool,
});
const snapshot = fields("at watermark roster counts plans", {
  watermark: int,
  roster: { type: ["integer", "null"] },
  counts: fields("total handovers reviews escalated overdue", {
    total: int,
    handovers: int,
    reviews: int,
    escalated: int,
    overdue: int,
  }),
  plans: pair(
    fields(settings + " minutes finish completed hourly remaining missed", {
      ...config,
      minutes: int,
      finish: int,
      completed: int,
      hourly: array(int),
      remaining: int,
      missed: int,
      minimum_staff: { type: ["integer", "null"], minimum: 0, maximum: 24 },
      stress: fields("completed missed finish", {
        completed: int,
        missed: int,
        finish: int,
      }),
    }),
  ),
});
const choice = { enum: ["A", "B"] };
const slide = fields("heading content layout", {
  layout: { enum: ["statement", "comparison", "stress"] },
  heading: { ...str, maxLength: 100 },
  content: { ...str, maxLength: 700 },
  notes: { ...str, maxLength: 800 },
});
const position = range(12);
const stage = { ...position, type: ["integer", "null"] };
const meta = "id stream_id revision title created_at state count actor";
const revision = {
  revision: int,
  count: position,
  state: { enum: ["Draft", "Published"] },
};
const deck = fields(meta, revision);
const decision = fields("id at choice total offline plans", {
  choice,
  total: int,
  offline: bool,
  plans: snapshot.properties.plans,
});
const actionState = {
  enum: [
    "Assigned",
    "Accepted",
    "Blocked",
    "Submitted",
    "Returned",
    "Verified",
    "Cancelled",
  ],
};
const actionItem = fields(
  "id title revision created_at briefing deck heading position version owner state due late",
  { revision: int, position, version: int, state: actionState, late: bool },
);
const operation = {
  enum: [
    "Accept",
    "Block",
    "Resume",
    "Submit",
    "Return",
    "Verify",
    "Reassign",
    "Cancel",
  ],
};
const windowHours = { enum: [1, 4, 8, 24, 48, 72, 168] };
const actionNote = { ...str, minLength: 1, maxLength: 800 };
const groups =
  "assigned verified late first_pass blocked returned cancelled open overdue";
const days = { enum: [7, 14, 30, 90] };
const totals = fields(groups + " median_minutes", {
  ...Object.fromEntries(groups.split(" ").map((k) => [k, int])),
  median_minutes: { type: ["number", "null"] },
});
const requiredText = (maxLength) => ({ ...str, minLength: 1, maxLength });
const assessment = {
  question: requiredText(180),
  hypotheses: {
    ...array(requiredText(100)),
    minItems: 2,
    maxItems: 4,
    uniqueItems: true,
  },
  judgment: requiredText(1200),
  gap: requiredText(600),
  confidence: { enum: ["Low", "Moderate", "High"] },
};
const assessmentFields =
  "question hypotheses record_id judgment gap confidence rows";
const evidenceRows = (saved) => ({
  ...array(
    fields(
      "id note ratings" +
        (saved ? " title stream_id revision action document" : ""),
      {
        note: requiredText(400),
        ratings: {
          ...array({ enum: ["Supports", "Conflicts", "Neutral", "Unclear"] }),
          minItems: 2,
          maxItems: 4,
        },
        ...(saved ? { revision: int, document: bool } : {}),
      },
    ),
  ),
  minItems: 1,
  maxItems: 12,
});
const zeroTo = (maximum) => ({ ...int, minimum: 0, maximum });
const exercise = fields(
  "people litres capacity stock output bays outage delivery arrival delay hours",
  {
    people: range(100000),
    litres: range(100),
    capacity: range(10000000),
    stock: zeroTo(10000000),
    output: zeroTo(10000),
    bays: zeroTo(6),
    outage: zeroTo(72),
    delivery: zeroTo(10000000),
    arrival: range(72),
    delay: zeroTo(72),
    hours: { enum: [24, 48, 72] },
    step: { enum: [2, 4, 6, 12] },
    backup: zeroTo(72),
    buffer: zeroTo(10000000),
  },
);
exercise.dependentRequired = {
  step: ["backup", "buffer"],
  backup: ["step", "buffer"],
  buffer: ["step", "backup"],
};
const amount = { type: "number", minimum: 0 };
const forecast = fields("points unmet overflow shortage_hours", {
  unmet: amount,
  overflow: amount,
  shortage_hours: int,
  points: array(
    fields("stock missing production ready delivered", {
      stock: amount,
      missing: amount,
      production: int,
      ready: int,
      delivered: int,
    }),
  ),
});
const stressResult = fields("unmet overflow shortage_hours gaps", {
  unmet: amount,
  overflow: amount,
  shortage_hours: zeroTo(72),
  gaps: { ...array(zeroTo(71)), maxItems: 72, uniqueItems: true },
});
const water = fields("settings at watermark equipment baseline disruption", {
  settings: exercise,
  stress: {
    ...array(
      fields("outage delay original contingency", {
        outage: zeroTo(72),
        delay: zeroTo(72),
        original: stressResult,
        contingency: stressResult,
      }),
    ),
    minItems: 1,
    maxItems: 25,
  },
  watermark: int,
  baseline: forecast,
  disruption: forecast,
  equipment: array(
    fields("id title revision hours finish", {
      revision: int,
      hours: int,
      finish: { type: ["integer", "null"] },
    }),
  ),
});
const schema = {
  "agencies#relief_preview": [
    exercise,
    fields("snapshot token", {
      snapshot: water,
      token: { type: ["string", "null"] },
    }),
  ],
  "agencies#relief_history": [null, array(fields("id created_at actor"))],
  "agencies#relief_exercise": [
    null,
    fields("snapshot note actor", { snapshot: water }),
  ],
  "agencies#assessments": [
    null,
    fields("total page items", {
      total: int,
      page: int,
      items: array(
        fields("id created_at body", {
          body: fields(assessmentFields + " stream actor revision", {
            ...assessment,
            revision: int,
            rows: evidenceRows(true),
          }),
        }),
      ),
    }),
  ],
  "agencies#action_metrics": [
    fields("", {
      days,
      group: { enum: groups.split(" ") },
      period: { enum: ["current", "previous"] },
      page: range(1000000),
      saved_id: str,
    }),
    fields("snapshot page total items token", {
      snapshot: fields("at days watermark current previous daily", {
        days,
        watermark: int,
        current: totals,
        previous: totals,
        daily: array(
          fields("until assigned verified", { assigned: int, verified: int }),
        ),
      }),
      page: int,
      total: int,
      token: { type: ["string", "null"] },
      items: array(
        fields(
          "id title revision created_at deck version position operation state due",
          {
            revision: int,
            version: int,
            position,
            state: actionState,
            operation: { enum: ["Assign", ...operation.enum] },
          },
        ),
      ),
    }),
  ],
  "agencies#action_reports": [
    null,
    array(fields("id actor note at days created_at", { days })),
  ],
  "agencies#briefing_actions": [
    null,
    fields("page counts items owners watermark", {
      page: int,
      watermark: int,
      owners: array(str),
      items: array(actionItem),
      counts: fields("open mine blocked returned review overdue soon closed", {
        open: int,
        mine: int,
        blocked: int,
        returned: int,
        review: int,
        overdue: int,
        soon: int,
        closed: int,
      }),
    }),
  ],
  "agencies#briefing_action": [
    null,
    fields("action instructions operations history watermark owners latest", {
      action: actionItem,
      watermark: int,
      latest: int,
      owners: array(str),
      operations: array(operation),
      history: array(
        fields("revision created_at state owner due actor operation note", {
          revision: int,
          state: actionState,
        }),
      ),
    }),
  ],
  "agencies#briefing_library": [
    null,
    fields("total page items", { total: int, page: int, items: array(deck) }),
  ],
  "agencies#briefings": [null, array(deck)],
  "agencies#show_briefing": [
    null,
    fields(meta + " slides source watermark history comments", {
      ...revision,
      slides: array(slide),
      source: { anyOf: [decision, { type: "null" }] },
      watermark: int,
      history: array(deck),
      comments: array(
        fields("id created_at briefing position actor note", { position }),
      ),
    }),
  ],
  "agencies#briefing_stage": [
    null,
    fields("position watermark", { position: stage, watermark: int }),
  ],
  "agencies#download_briefing": [null, "text/html"],
  "agencies#readiness": [
    fields("plans", {
      plans: pair(fields(settings, config)),
      offline: bool,
      page: range(100000),
      filter: {
        enum: ["all", "review", "handover", "escalated", "delayed", "improved"],
      },
    }),
    fields("snapshot token total page items", {
      snapshot,
      page: int,
      total: int,
      items: array(
        fields(
          "id stream_id revision title created_at kind detail due escalated a b",
          {
            revision: int,
            kind: { enum: ["review", "handover"] },
            due: { type: ["string", "null"] },
            escalated: bool,
            a: outcome,
            b: outcome,
          },
        ),
      ),
    }),
  ],
  "agencies#plans": [
    null,
    array(
      fields("id snapshot actor note choice created_at", { snapshot, choice }),
    ),
  ],
  "agencies#handovers": [
    null,
    fields("page counts items", {
      page: int,
      counts: fields("all incoming sent returned overdue soon", {
        overdue: int,
        soon: int,
        all: int,
        incoming: int,
        sent: int,
        returned: int,
      }),
      items: array(handover),
    }),
  ],
  "agencies#handover": [
    null,
    fields("watermark head handover note response items history", {
      watermark: int,
      handover,
      response: { type: ["string", "null"] },
      items: array(
        fields("sent current change", {
          sent: agencyAlert,
          current: { anyOf: [agencyAlert, { type: "null" }] },
          change: { type: ["string", "null"] },
        }),
      ),
      history: array(handover),
    }),
  ],
  "sessions#create": [
    fields("email password", {
      portal,
    }),
    account,
  ],
  "agencies#discover": [
    fields("mode question", {
      mode: { enum: ["ask", "search"] },
      question: { type: "string", maxLength: 200 },
      match: { enum: ["all", "any"] },
      from: str,
      through: str,
      scope: { enum: ["all", "records", "history", "video", "documents"] },
      page: int,
    }),
    fields("mode answer total page now watermark sources", {
      total: int,
      page: int,
      watermark: int,
      sources: array(
        fields(
          "id kind stream_id title revision created_at current label excerpt page",
          { current: bool, revision: int, page: { type: ["integer", "null"] } },
        ),
      ),
    }),
  ],
  "agencies#source": [
    null,
    fields("id kind stream_id title revision created_at body linked", {
      revision: int,
      body: obj,
      linked: { type: ["object", "null"] },
    }),
  ],
  "agencies#index": [
    null,
    fields(
      "items partial desks categories families custodians owners member watermark",
      {
        items: array(
          fields("id stream_id title revision body created_at", {
            revision: int,
            body: obj,
          }),
        ),
        partial: bool,
        desks: array(str),
        categories: array(str),
        families: array(str),
        custodians: array(),
        owners: array(fields("id label")),
        watermark: int,
      },
    ),
  ],
  "agencies#alerts": [
    null,
    fields("now watermark page counts items", {
      watermark: int,
      page: int,
      counts: fields("open unclaimed mine escalated reviewed all", {
        open: int,
        unclaimed: int,
        mine: int,
        escalated: int,
        reviewed: int,
        all: int,
      }),
      items: array(agencyAlert),
    }),
  ],
  "agencies#alert_history": [
    null,
    array(
      fields("id at source revision rules actor action note owner", {
        owner: { type: ["string", "null"] },
        revision: int,
        rules: array(str),
      }),
    ),
  ],
  "agencies#review": [
    null,
    fields(
      "record watermark connections draft documents reports saved reported_revision",
      {
        reported_revision: { type: ["integer", "null"] },
        record: fields("id title stream_id revision created_at", {
          revision: int,
        }),
        watermark: int,
        connections: array(
          fields("id stream_id revision type label detail relation", {
            revision: int,
          }),
        ),
        draft: fields("title text references", {
          references: array(fields("id label title")),
        }),
        documents: int,
        reports: int,
        saved: array(
          fields("id stream_id title revision created_at base", {
            revision: int,
          }),
        ),
      },
    ),
  ],
  "agencies#compare": [
    null,
    fields("earlier later changes", {
      earlier: fields("id title stream_id revision created_at", {
        revision: int,
      }),
      later: fields("id title stream_id revision created_at", {
        revision: int,
      }),
      changes: array(
        fields("label before after", {
          before: { type: ["string", "null"] },
          after: { type: ["string", "null"] },
        }),
      ),
    }),
  ],
  "agencies#timeline": [
    null,
    fields("page total events", {
      page: int,
      total: int,
      events: array(
        fields(
          "id title stream_id revision created_at action document detail state actor seal task",
          {
            revision: int,
            document: bool,
            actor: { type: ["string", "null"] },
            seal: { type: ["string", "null"] },
            task: { type: ["string", "null"] },
          },
        ),
      ),
    }),
  ],
  "agencies#report_pdf": [null, "application/pdf"],
  "agencies#desk_times": [
    null,
    fields("now times", {
      times: array(
        fields("stream_id opened assigned moves revision", {
          assigned: { type: ["string", "null"] },
          moves: int,
          revision: int,
        }),
      ),
    }),
  ],
  "agencies#custody": [
    null,
    fields("seal more events", {
      more: bool,
      events: array(
        fields("revision at action actor note holder pending", {
          revision: int,
          pending: { type: ["string", "null"] },
        }),
      ),
    }),
  ],
  "agencies#briefing": [
    null,
    fields("buckets now partial activity", {
      buckets: array(
        fields("at opened revised", { opened: int, revised: int }),
      ),
      partial: bool,
      activity: array(
        fields(
          "id stream_id revision created_at title action by note state task",
          { revision: int, task: { type: ["string", "null"] } },
        ),
      ),
    }),
  ],
  "agencies#reminder": [null, "text/calendar"],
  "agencies#history": [
    null,
    array(
      fields("id stream_id revision body created_at", {
        revision: int,
        body: obj,
      }),
    ),
  ],
  "sessions#show": [null, account],
  "sessions#destroy": [null, null],
  "sessions#switch": [fields("workspace"), account],
  "sessions#recover": [fields("email"), fields("message")],
  "sessions#activate": [fields("email token password"), null],
  "records#briefing": [
    null,
    fields(
      "warehouses cartons mapped shipments invoices regions pending unread",
      {
        warehouses: int,
        cartons: int,
        mapped: int,
        shipments: int,
        invoices: int,
        regions: obj,
        pending: array(),
        unread: int,
      },
    ),
  ],
  "records#catalog": [null, fields("types links", { types: obj, links: obj })],
  "records#index": [
    null,
    fields("watermark objects links reports filters partial", {
      watermark: int,
      objects: array(site),
      links: array(),
      reports: array(),
      filters: array(),
      partial: bool,
    }),
  ],
  "records#show": [
    null,
    fields("object history assertions evidence", {
      object: site,
      history: array(),
      assertions: array(),
      evidence: { type: ["object", "null"] },
    }),
  ],
  "records#expand": [
    null,
    fields("partial objects links", {
      partial: bool,
      objects: array(site),
      links: array(),
    }),
  ],
  "records#fields": [null, array()],
  "records#historical_count": [
    null,
    fields("effective known then now", {
      then: { type: ["object", "null"] },
      now: { type: ["object", "null"] },
    }),
  ],
  "records#fixture": [null, fields("csv")],
  "records#preview": [
    sources,
    fields("headers fields mapping rows count", {
      headers: array(str),
      fields: array(str),
      mapping: obj,
      rows: array(),
      count: int,
    }),
  ],
  "records#validate_rows": [
    sources,
    fields("added corrected unchanged rejects", {
      added: int,
      corrected: int,
      unchanged: int,
      rejects: array(),
    }),
  ],
  "records#mappings": [null, array()],
  "records#runs": [
    null,
    fields("watermark runs", { watermark: int, runs: array() }),
  ],
  "records#collection": [null, fields("id title body", { body: obj })],
  "records#report": [
    null,
    fields("id title body watermark pending approvable", {
      body: fields("rows", { rows: array(site) }),
      watermark: int,
      pending: bool,
      approvable: bool,
    }),
  ],
  "records#export": [null, "text/html"],
  "records#audit": [null, fields("rows more", { rows: array(), more: bool })],
  "reviews#patterns": [
    null,
    fields("options patterns", { options: array(), patterns: array() }),
  ],
  "reviews#run_pattern": [
    fields("steps", { steps, code: str }),
    fields("stages partial", { stages: array(), partial: bool }),
  ],
  "reviews#explore": [
    fields("", {
      search: str,
      minimum: count,
      region: str,
      sort: count,
      bbox: str,
      period: str,
      cursor: { type: ["string", "null"] },
      include_links: bool,
    }),
    fields("rows buckets shipments", {
      rows: array(site),
      buckets: array(),
      shipments: int,
    }),
  ],
  "reviews#matches": [
    null,
    fields("members candidates groups", {
      members: array(),
      candidates: array(array()),
      groups: array(),
    }),
  ],
  "governance#operations": [
    null,
    fields("hold days failed inventory", {
      hold: bool,
      days: int,
      failed: int,
      inventory: array(),
    }),
  ],
  "governance#access": [
    null,
    fields("members watermark", { members: array(), watermark: int }),
  ],
  "governance#history": [null, array(entry)],
  "governance#review_retention": [
    null,
    fields("hold counts dependencies releases", {
      hold: bool,
      counts: int,
      dependencies: obj,
      releases: int,
    }),
  ],
  "governance#preview": [
    proposal,
    fields("schema affected addition", { schema: obj, affected: int }),
  ],
  "studio#index": [null, array(entry)],
  "studio#versions": [null, array(entry)],
  "studio#visuals": [null, array(entry)],
  "studio#assignees": [null, array(fields("id label"))],
  "studio#audience": [null, fields("ready", { ready: bool })],
  "resources#media": [null, "video/mp4"],
  "resources#offline": [
    fields("device", { token: str }),
    {
      anyOf: [
        fields("token"),
        fields("conflicts reviewed", { conflicts: int, reviewed: int }),
      ],
    },
  ],
  "resources#intelligence": [
    fields("target view cross_region", {
      target: { ...int, minimum: 1, maximum: 2147483647 },
      view: {
        enum: [
          "shortage",
          "surplus",
          "inventory",
          "highest",
          "lowest",
          "unmarked",
          "uninspected",
        ],
      },
      cross_region: bool,
      region: str,
      limit: { ...int, minimum: 1, maximum: 50 },
    }),
    fields(
      "summary regions matched matched_stock evidence moved local_count local_moved transfers transfer_count watermark",
      {
        summary: fields("count stock below gap spare", {
          count: int,
          stock: int,
          below: int,
          gap: int,
          spare: int,
        }),
        regions: array(),
        matched: int,
        matched_stock: int,
        evidence: array(site),
        moved: int,
        local_moved: int,
        local_count: int,
        transfers: array(
          fields("from to quantity from_after to_after", {
            from: site,
            to: site,
            quantity: int,
            from_after: int,
            to_after: int,
          }),
        ),
        transfer_count: int,
        watermark: int,
      },
    ),
  ],
  "resources#lookup": [
    fields("term", { offline: bool }),
    fields("registry citations remote partial", {
      registry: obj,
      citations: array(),
      remote: array(),
      partial: bool,
    }),
  ],
};
const writes = {
  "agencies#save_relief": fields("token reviewed note", {
    reviewed: { const: true },
    note: requiredText(800),
  }),
  "agencies#save_assessment": fields(assessmentFields + " reviewed", {
    ...assessment,
    reviewed: { const: true },
    rows: evidenceRows(false),
  }),
  "agencies#save_action_report": fields("token note reviewed", {
    note: { ...str, minLength: 1, maxLength: 1000 },
    reviewed: { const: true },
  }),
  "agencies#assign_action": fields("briefing position title note owner hours", {
    title: { ...str, maxLength: 120 },
    note: actionNote,
    position,
    hours: windowHours,
  }),
  "agencies#change_action": fields("operation note", {
    operation,
    note: actionNote,
    owner: str,
    hours: windowHours,
    reviewed: bool,
  }),
  "agencies#save_briefing": fields("title slides", {
    title: { ...str, maxLength: 100 },
    previous_id: { type: ["string", "null"] },
    plan_id: { type: ["string", "null"] },
    slides: {
      ...array({ ...slide, required: [...slide.required, "notes"] }),
      minItems: 1,
      maxItems: 12,
    },
  }),
  "agencies#publish_briefing": fields("reviewed", {
    reviewed: { const: true },
  }),
  "agencies#comment_briefing": fields("position note", {
    position,
    note: { ...str, maxLength: 500 },
  }),
  "agencies#broadcast_briefing": fields("position", { position: stage }),
  "agencies#save_plan": fields("token reviewed note choice", {
    note: { ...str, minLength: 1, maxLength: 800 },
    reviewed: { const: true },
    choice,
  }),
  "agencies#send_handover": fields("recipient title note items reviewed", {
    title: { type: "string", maxLength: 100 },
    note: { type: "string", maxLength: 1200 },
    reviewed: { const: true },
    previous_id: str,
    hours: { enum: [0, 1, 4, 8, 24] },
    items: {
      ...array(
        fields("id stream_id rules decision_id owner", {
          rules: array(str),
          decision_id: { type: ["string", "null"] },
          owner: { type: ["string", "null"] },
        }),
      ),
      minItems: 1,
      maxItems: 12,
    },
  }),
  "agencies#respond_handover": fields("operation response", {
    operation: { enum: ["Return", "Withdraw", "Acknowledge"] },
    reviewed: bool,
    response: { type: "string", maxLength: 500 },
  }),
  "agencies#update_alert": fields("operation rules note", {
    operation: {
      enum: [
        "Claim",
        "Release",
        "Review",
        "Reopen",
        "Assign",
        "Escalate",
        "Clear",
      ],
    },
    recipient: str,
    rules: array(str),
    note: { type: "string", maxLength: 500 },
  }),
  "agencies#save_report": fields("record_id note reviewed", {
    note: { type: "string", maxLength: 1200 },
    reviewed: { const: true },
  }),
  "agencies#document": fields("title pages format reviewed", {
    title: { type: "string", maxLength: 120 },
    format: { enum: ["Text", "PDF", "Image OCR", "PDF with OCR"] },
    pages: { ...array(str), minItems: 1, maxItems: 12 },
    reviewed: { const: true },
    record_id: str,
  }),
  "agencies#create": fields("title note", {
    category: str,
    priority: str,
    family: str,
  }),
  "agencies#update_record": fields("operation note", {
    owner: str,
    subject: { type: "string", maxLength: 120 },
    due: str,
    source: str,
    tag: { enum: ["Review", "Visibility", "Condition", "Scene change"] },
    time_ms: { type: "integer", minimum: 0, maximum: 14400000 },
    desk: str,
    seal: str,
    description: str,
    recipient: str,
    hours: int,
  }),
  "records#stage": sources,
  "records#resume": fields("operation"),
  "records#save_mapping": { allOf: [sources, fields("title")] },
  "records#import": sources,
  "records#record_field": fields("key value reason", { value: {} }),
  "records#assertion": fields("kind cartons locator", { cartons: count }),
  "records#correct": fields("cartons reason effective_on", { cartons: count }),
  "records#publish": fields("title ids", { ids: array(str) }),
  "records#approve": obj,
  "records#save_filter": fields("title filter", { filter: obj, shared: bool }),
  "governance#invite": fields("email role"),
  "governance#retain": fields("days", { days: count, hold: bool }),
  "governance#retry_failed": obj,
  "governance#grant": fields("grant", { grant: obj }),
  "governance#publish": proposal,
  "reviews#decide": fields("primary secondary reason decision"),
  "reviews#revise": obj,
  "reviews#save_pattern": fields("title steps", { steps, code: str }),
  "studio#create": fields("kind"),
  "studio#block": fields("text"),
  "studio#revise": fields("operation"),
  "resources#segment": fields("source title start finish", {
    start: count,
    finish: count,
  }),
};
const json = (schema) => ({ "application/json": { schema } });
const binary = (mime) => ({
  [mime]: { schema: { type: "string", format: "binary" } },
});
const spec = {
  openapi: "3.1.0",
  info: {
    title: "ATLAS local workspace",
    version: "1.0.0",
    description:
      "Cookie sessions. Start with the Rails page CSRF token. Access is scoped to the active workspace. Commands use quoted revisions and a unique command key.",
  },
  servers: [{ url: "/api/v1" }],
  components: {
    securitySchemes: {
      session: { type: "apiKey", in: "cookie", name: "_atlas" },
    },
    responses: {
      Problem: {
        description: "Denied, missing, stale or invalid request",
        content: json(fields("error", { error: fields("message") })),
      },
    },
  },
  security: [{ session: [] }],
  paths: {},
};
const source = readFileSync("config/routes.rb", "utf8").split(
  'scope "/api/v1" do',
)[1];
for (const [, verb, route, action] of source.matchAll(
  /^    (get|post|delete) "([^"]+)" => "(\w+#\w+)"/gm,
)) {
  const path = route.replace(/:(\w+)/g, "{$1}");
  const command = writes[action];
  assert(command || schema[action], "Missing contract for " + action);
  const [input, output] = command ? [command, fields("id")] : schema[action];
  const parameters = [];
  const add = (name, where = "header", required = true, description = name) =>
    parameters.push({ name, in: where, required, description, schema: str });
  for (const [, name] of path.matchAll(/\{(\w+)\}/g)) add(name, "path");
  if (!action.startsWith("sessions#")) {
    add("X-Workspace");
    add("X-Access-Epoch", "header", false);
  }
  if (verb !== "get") add("X-CSRF-Token");
  if (command) {
    add("Idempotency-Key");
    add(
      "If-Match",
      "header",
      true,
      action === "studio#block"
        ? "Quoted block version"
        : "Quoted workspace watermark",
    );
  }
  if (action === "records#historical_count") {
    add("effective", "query");
    add("known", "query");
  }
  if (action === "records#audit")
    for (const k of ["before", "actor", "from", "to", "action_name"])
      add(k, "query", false);
  if (action === "agencies#briefing_actions") {
    add(
      "group",
      "query",
      false,
      "open, mine, blocked, returned, review, soon, overdue or closed",
    );
    add("owner", "query", false, "Current owner membership ID");
    add("order", "query", false, "default, newest or oldest");
    add(
      "q",
      "query",
      false,
      "Literal action, instruction, latest note, slide or briefing text",
    );
    add("page", "query", false, "Page starting at 1");
  }
  if (action === "agencies#briefing_library") {
    add("q", "query", false, "Literal title, slide heading or audience text");
    add("group", "query", false, "current, published, drafts or history");
    add("page", "query", false, "Page starting at 1");
  }
  if (action === "agencies#handovers") {
    add(
      "group",
      "query",
      false,
      "all, incoming, sent, returned, overdue or soon",
    );
    add(
      "q",
      "query",
      false,
      "Search title, notes, response or included record titles",
    );
    add("page", "query", false, "Page starting at 1");
  }
  if (action === "agencies#alerts") {
    add(
      "group",
      "query",
      false,
      "open, unclaimed, mine, escalated, reviewed or all",
    );
    add(
      "rule",
      "query",
      false,
      "all, overdue, soon, urgent, intake, transfer or service",
    );
    add("page", "query", false, "Page number starting at 1");
    add("q", "query", false, "Record title substring");
  }
  if (action === "agencies#assessments")
    add("page", "query", false, "Page number starting at 1");
  if (action === "agencies#compare") {
    add("from", "query", true, "Earlier revision");
    add("to", "query", true, "Later revision");
  }
  if (action === "agencies#timeline") {
    add("q", "query", false, "Literal search within the record history");
    add("page", "query", false, "Page, starting at 1");
    add("group", "query", false, "all, records, documents, tasks or video");
    add("order", "query", false, "asc or desc");
  }
  if (action === "agencies#custody") {
    add(
      "position",
      "query",
      true,
      "Zero-based exhibit position on current file revision",
    );
    add("before", "query", false, "Exclusive upper revision for older changes");
  }
  if (action === "agencies#briefing")
    add("hours", "query", false, "8, 24 or 168 hours");
  if (action === "records#fixture") add("extra", "query", false);
  if (action === "resources#media") add("Range", "header", false);
  const responses = { default: { $ref: "#/components/responses/Problem" } };
  const success = { description: "Successful response" };
  if (output)
    success.content =
      typeof output === "string" ? binary(output) : json(output);
  if (command) {
    responses[200] = {
      description: "Replay or unchanged data",
      content: json(output),
    };
    if (action === "records#stage")
      responses[202] = {
        description: "Import queued",
        content: json(fields("id status_url")),
      };
    else responses[201] = success;
  } else responses[output ? 200 : 204] = success;
  if (action === "resources#media") {
    responses[206] = success;
    responses[416] = { description: "Range not satisfiable" };
  }
  const op = {
    operationId:
      action.replace("#", "_") + (path === "/media/{id}" ? "_segment" : ""),
    tags: [action.split("#")[0]],
    parameters,
    responses,
  };
  if (input) op.requestBody = { required: true, content: json(input) };
  if (
    ["sessions#create", "sessions#recover", "sessions#activate"].includes(
      action,
    )
  )
    op.security = [];
  (spec.paths[path] ??= {})[verb] = op;
  if (action === "records#report")
    spec.paths[path + ".pdf"] = {
      get: {
        ...op,
        operationId: "records_pdf",
        responses: {
          200: {
            description: "Reviewed PDF",
            content: binary("application/pdf"),
          },
          default: responses.default,
        },
      },
    };
}
const validator = new Ajv({ strict: false, allErrors: true });
const validate = (schema, body, label) => {
  const fn = validator.compile(schema);
  if (!fn(body))
    throw Error(
      label +
        ": " +
        fn.errors.map((e) => e.instancePath + " " + e.keyword).join(", "),
    );
};
export function checkExchange(verb, path, input, status, output) {
  const op = spec.paths[path][verb];
  if (op.requestBody)
    validate(
      op.requestBody.content["application/json"].schema,
      input,
      op.operationId + " request",
    );
  const result = op.responses[status];
  assert(result, "Unexpected " + status + " for " + op.operationId);
  if (result.content)
    validate(
      result.content["application/json"].schema,
      output,
      op.operationId + " response",
    );
}
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const file = "docs/openapi.yaml";
  if (process.argv.includes("--write"))
    writeFileSync(
      file,
      stringify(spec, { aliasDuplicateObjects: false, lineWidth: 110 }),
    );
  assert.deepEqual(
    parse(readFileSync(file, "utf8")),
    spec,
    "API contract drift. Run node test/contracts.mjs --write",
  );
  const ids = new Set();
  for (const op of Object.values(spec.paths).flatMap((p) => Object.values(p))) {
    assert(!ids.has(op.operationId));
    ids.add(op.operationId);
    if (op.requestBody)
      validator.compile(op.requestBody.content["application/json"].schema);
    for (const r of Object.values(op.responses))
      if (r.content?.["application/json"])
        validator.compile(r.content["application/json"].schema);
  }
  assert.throws(
    () => checkExchange("post", "/patterns/run", { steps: "bad" }, 200, {}),
    /request/,
  );
  assert.throws(
    () => checkExchange("get", "/objects", null, 200, { objects: [] }),
    /response/,
  );
  console.log(ids.size + " API operations checked");
}
