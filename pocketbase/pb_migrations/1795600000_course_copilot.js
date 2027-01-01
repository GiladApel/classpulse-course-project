/// <reference path="../pb_data/types.d.ts" />

// Course Copilot (F11, ADR-017). No rules on the two collections: only the API reads them. A passage is a copy of
// material that students see elsewhere under its own rules, and a question is never shown with its author.
// `recordings.transcript` keeps the text of an uploaded transcript, hidden; it is searched only while the summary is published.
migrate(
  (app) => {
    const relation = (name, collection) => ({ type: "relation", name, collectionId: app.findCollectionByNameOrId(collection).id, maxSelect: 1, cascadeDelete: true });
    app.save(
      new Collection({
        type: "base",
        name: "course_passages",
        fields: [
          { ...relation("course", "courses"), required: true },
          { ...relation("session", "sessions"), required: true },
          relation("material", "materials"),
          { type: "text", name: "key", required: true, max: 80 },
          { type: "select", name: "kind", required: true, maxSelect: 1, values: ["transcript", "summary", "file", "practice", "poll"] },
          { type: "text", name: "text", required: true, max: 10000 },
          // PocketBase numbers cannot be null: -1 means "none".
          { type: "number", name: "start_sec" },
          { type: "number", name: "page" },
          { type: "json", name: "vector", maxSize: 40000 },
        ],
        indexes: ["CREATE UNIQUE INDEX idx_course_passages_key ON course_passages (course, key)"],
      }),
    );
    app.save(
      new Collection({
        type: "base",
        name: "copilot_questions",
        fields: [
          { ...relation("course", "courses"), required: true },
          { type: "text", name: "student_number", required: true, max: 20 },
          { type: "text", name: "text", required: true, max: 500 },
          { type: "select", name: "outcome", required: true, maxSelect: 1, values: ["answered", "uncovered", "guided"] },
          { type: "date", name: "at", required: true },
        ],
        indexes: ["CREATE INDEX idx_copilot_questions_course ON copilot_questions (course, at)", "CREATE INDEX idx_copilot_questions_student ON copilot_questions (student_number, at)"],
      }),
    );

    const recordings = app.findCollectionByNameOrId("recordings");
    recordings.fields.add(new TextField({ name: "transcript", max: 500000, hidden: true }));
    app.save(recordings);

    const events = app.findCollectionByNameOrId("learning_events");
    events.fields.getByName("verb").values = ["checked-in", "removed", "lost", "answered", "checked", "graded", "asked"];
    events.fields.getByName("object_type").values = ["lesson", "poll", "homework", "course"];
    app.save(events);
  },
  (app) => {
    const events = app.findCollectionByNameOrId("learning_events");
    app.db().newQuery("DELETE FROM learning_events WHERE verb = 'asked'").execute();
    events.fields.getByName("verb").values = ["checked-in", "removed", "lost", "answered", "checked", "graded"];
    events.fields.getByName("object_type").values = ["lesson", "poll", "homework"];
    app.save(events);

    const recordings = app.findCollectionByNameOrId("recordings");
    recordings.fields.removeByName("transcript");
    app.save(recordings);

    app.delete(app.findCollectionByNameOrId("copilot_questions"));
    app.delete(app.findCollectionByNameOrId("course_passages"));
  },
);
