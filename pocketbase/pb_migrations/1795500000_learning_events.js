/// <reference path="../pb_data/types.d.ts" />

// Learning events (ADR-019): one row per learning action, written by the API in the same batch (transaction) as the
// action's own record. No rules: only the API reads or writes them, because a row names the student behind an anonymous
// "I'm lost" tap. Deleting the lesson, the course or the homework deletes its events.
migrate(
  (app) => {
    const relation = (name, collection) => ({ type: "relation", name, collectionId: app.findCollectionByNameOrId(collection).id, maxSelect: 1, cascadeDelete: true });
    app.save(
      new Collection({
        type: "base",
        name: "learning_events",
        fields: [
          { type: "date", name: "at", required: true },
          { type: "text", name: "actor", required: true, max: 20 },
          { type: "select", name: "verb", required: true, maxSelect: 1, values: ["checked-in", "removed", "lost", "answered", "checked", "graded"] },
          { type: "select", name: "object_type", required: true, maxSelect: 1, values: ["lesson", "poll", "homework"] },
          { type: "text", name: "object_id", required: true, max: 20 },
          relation("session", "sessions"),
          relation("course", "courses"),
          relation("assignment", "assignments"),
          { type: "json", name: "result", maxSize: 20000 },
        ],
        indexes: [
          "CREATE INDEX idx_learning_events_session ON learning_events (session, at)",
          "CREATE INDEX idx_learning_events_course ON learning_events (course, at)",
          "CREATE INDEX idx_learning_events_actor ON learning_events (actor, at)",
        ],
      }),
    );

    const settings = app.settings();
    settings.batch.enabled = true;
    settings.batch.maxRequests = 10;
    settings.batch.timeout = 5;
    app.save(settings);
  },
  (app) => {
    const settings = app.settings();
    settings.batch.enabled = false;
    app.save(settings);
    app.delete(app.findCollectionByNameOrId("learning_events"));
  },
);
